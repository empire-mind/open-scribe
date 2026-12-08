/**
 * A calendar event's prep, as the web app and the Mac app's API ask for it:
 * the event is read from the person's calendar (never taken from the
 * client), and its prep is started when it needs to be.
 */
import { connectUrl, type EveryAppUser } from "@every-app/sdk/server";
import { env } from "cloudflare:workers";
import type { CalendarEvent, MeetingPrep } from "@/api/contract";
import { calendarEvent, CalendarError, calendarStatus } from "../calendar";
import {
  ensurePrep,
  getPrep,
  NoGuests,
  prepPath,
  withConnectUrl,
} from "./preps";
import { startRun } from "./run";

export type PrepAnswer =
  | { prep: MeetingPrep; event: CalendarEvent | null }
  | { error: "not_connected"; connectUrl: string | null }
  | { error: "not_found" | "no_guests" | "google_error" };

/** A Google event id: base32hex letters and digits, `_` before a recurring instance's time. */
const EVENT_ID = /^[A-Za-z0-9_-]{1,255}$/;

export async function prepOfEvent(
  request: Request,
  user: EveryAppUser,
  eventId: string,
  { force = false }: { force?: boolean } = {},
): Promise<PrepAnswer> {
  if (!EVENT_ID.test(eventId)) return { error: "not_found" };
  const origin = new URL(request.url).origin;
  const page = new URL(prepPath(eventId), origin).href;
  const status = await calendarStatus(request, page);
  if (!status.available || !status.connected) {
    return {
      error: "not_connected",
      connectUrl: status.available ? status.connectUrl : null,
    };
  }
  let event;
  try {
    event = await calendarEvent(request, eventId);
  } catch (error) {
    if (error instanceof CalendarError) return { error: "google_error" };
    throw error;
  }
  const allow = connectUrl({
    env,
    provider: "google-workspace",
    returnTo: page,
  });
  if (!event) {
    // Gone from the calendar: the prep made before, if any.
    const kept = await getPrep(user, eventId, origin);
    return kept
      ? { prep: withConnectUrl(kept, allow), event: null }
      : { error: "not_found" };
  }
  try {
    const prep = await ensurePrep(user, event, { force, origin, startRun });
    return { prep: withConnectUrl(prep, allow), event };
  } catch (error) {
    if (error instanceof NoGuests) return { error: "no_guests" };
    throw error;
  }
}
