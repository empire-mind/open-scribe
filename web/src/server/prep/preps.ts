/**
 * Meeting preps in the database: reading them, and starting one (the work
 * itself runs on the queue, src/server/prep/run.ts). Each is its owner's
 * alone: every query is scoped to the organization and the person.
 */
import { and, eq, inArray, isNull, lt } from "drizzle-orm";
import type {
  CalendarEvent,
  MeetingPrep,
  MeetingPrepContent,
  PrepCost,
  PrepSources,
  PrepSummary,
} from "@/api/contract";
import { db } from "@/db";
import { meetingPreps, meetings, prepResearch } from "@/db/schema";
import { chunk, rowsPerStatement } from "../d1";
import type { Viewer } from "../viewer";
import { guestKey, guestsOf, preparesAhead } from "./guests";
import type { ResearchCache } from "./research";

/** A run that hasn't finished in this long died (a deploy, a crash). */
const PREP_STALE_MS = 10 * 60_000;
/** Preps start unasked for meetings starting this soon. */
const AHEAD_MS = 12 * 3_600_000;
/** A prep older than this is written again before the meeting. */
const REFRESH_AFTER_MS = 24 * 3_600_000;
/** An `unavailable` prep is tried again on view after this long. */
const RETRY_UNAVAILABLE_MS = 10 * 60_000;
/** Preps started unasked per read of the upcoming list. */
const AHEAD_PER_PASS = 3;

/** The person asking, with the address their mail and domain are read by. */
type PrepViewer = Viewer & { email: string };

/** Starts a run on the queue: the prep's id and the run's token (its `startedAt`). */
export type StartRun = (prepId: string, run: string) => Promise<void>;

type Row = typeof meetingPreps.$inferSelect;

export class NoGuests extends Error {}

function parse<T>(value: string | null): T | null {
  if (!value) return null;
  try {
    return JSON.parse(value) as T;
  } catch {
    return null;
  }
}

/** The path of an event's prep page. */
export function prepPath(eventId: string): string {
  return `/prep/${encodeURIComponent(eventId)}`;
}

function isStale(row: Row, now: number): boolean {
  return (
    row.status === "preparing" &&
    (!row.startedAt || now - Date.parse(row.startedAt) > PREP_STALE_MS)
  );
}

function summary(row: Row, now = Date.now()): PrepSummary {
  return {
    status: isStale(row, now) ? "failed" : row.status,
    preparedAt: row.preparedAt,
  };
}

function toPrep(row: Row, origin: string): MeetingPrep {
  const stale = isStale(row, Date.now());
  return {
    ...summary(row),
    eventId: row.calendarEventId,
    title: row.title,
    startsAt: row.startsAt,
    content: parse<MeetingPrepContent>(row.content),
    sources: parse<PrepSources>(row.sources),
    cost: parse<PrepCost>(row.cost),
    error: stale
      ? "Preparing took too long and stopped."
      : row.status === "failed"
        ? (row.error ?? "The prep couldn't be written.")
        : null,
    url: new URL(prepPath(row.calendarEventId), origin).href,
  };
}

function owned(viewer: Viewer) {
  return and(
    eq(meetingPreps.orgId, viewer.orgId),
    eq(meetingPreps.ownerUserId, viewer.id),
  );
}

async function rowFor(viewer: Viewer, eventId: string): Promise<Row | null> {
  const [row] = await db
    .select()
    .from(meetingPreps)
    .where(and(owned(viewer), eq(meetingPreps.calendarEventId, eventId)));
  return row ?? null;
}

/**
 * The prep with where to allow Scribe to read the person's mail, when that is
 * what it lacks (a run in the background has no page to come back to).
 */
export function withConnectUrl(
  prep: MeetingPrep,
  connectUrl: string | null,
): MeetingPrep {
  if (prep.sources?.mail.state !== "not_connected" || !connectUrl) return prep;
  return {
    ...prep,
    sources: { ...prep.sources, mail: { state: "not_connected", connectUrl } },
  };
}

/** The person's prep of a calendar event, or null when there is none. */
export async function getPrep(
  viewer: Viewer,
  eventId: string,
  origin: string,
): Promise<MeetingPrep | null> {
  const row = await rowFor(viewer, eventId);
  return row ? toPrep(row, origin) : null;
}

/**
 * The prep of the calendar event a meeting was recorded from: the owner's
 * alone, so null for anyone else, even on a meeting shared with the team.
 */
export async function prepForMeeting(
  viewer: Viewer,
  meetingId: string,
  origin: string,
): Promise<MeetingPrep | null> {
  const [meeting] = await db
    .select({ eventId: meetings.calendarEventId })
    .from(meetings)
    .where(
      and(
        eq(meetings.id, meetingId),
        eq(meetings.orgId, viewer.orgId),
        eq(meetings.ownerUserId, viewer.id),
      ),
    );
  if (!meeting?.eventId) return null;
  return getPrep(viewer, meeting.eventId, origin);
}

/** The person's preps of these events, by event id (for the upcoming list). */
export async function prepSummaries(
  viewer: Viewer,
  eventIds: string[],
): Promise<Record<string, PrepSummary>> {
  if (eventIds.length === 0) return {};
  const parts = await Promise.all(
    chunk([...new Set(eventIds)], rowsPerStatement(1, 2)).map((ids) =>
      db
        .select()
        .from(meetingPreps)
        .where(and(owned(viewer), inArray(meetingPreps.calendarEventId, ids))),
    ),
  );
  const now = Date.now();
  return Object.fromEntries(
    parts.flat().map((row) => [row.calendarEventId, summary(row, now)]),
  );
}

type Reason = "new" | "asked" | "guests" | "refresh" | "retry";

/** Whether a prep should be (re)written now, and why; null to leave it. */
function reasonToStart(
  row: Row | null,
  key: string,
  { force, ahead, now }: { force: boolean; ahead: boolean; now: number },
): Reason | null {
  if (!row) return "new";
  if (row.guestKey !== key) return "guests";
  const running = row.status === "preparing" && !isStale(row, now);
  if (force) return running ? null : "asked";
  if (
    row.status === "unavailable" &&
    now - Date.parse(row.preparedAt ?? row.updatedAt) > RETRY_UNAVAILABLE_MS
  ) {
    return "retry";
  }
  if (
    ahead &&
    row.status === "ready" &&
    row.preparedAt &&
    now - Date.parse(row.preparedAt) > REFRESH_AFTER_MS
  ) {
    return "refresh";
  }
  return null;
}

/**
 * The prep of a calendar event, started first when there is none, when its
 * guest list changed, or when `force` asks (unless it's being written).
 * Throws `NoGuests` for an event with nobody else on it.
 */
export async function ensurePrep(
  viewer: PrepViewer,
  event: Pick<CalendarEvent, "id" | "title" | "start" | "attendees">,
  {
    force = false,
    ahead = false,
    origin,
    startRun,
  }: { force?: boolean; ahead?: boolean; origin: string; startRun: StartRun },
): Promise<MeetingPrep> {
  const guests = guestsOf(event.attendees, viewer.email);
  if (guests.length === 0) throw new NoGuests();
  const key = guestKey(guests);
  const now = Date.now();
  const row = await rowFor(viewer, event.id);
  const reason = reasonToStart(row, key, { force, ahead, now });
  if (!reason) return toPrep(row!, origin);
  const run = new Date(now).toISOString();
  const fields = {
    title: event.title.slice(0, 255),
    startsAt: event.start,
    attendees: event.attendees,
    ownerEmail: viewer.email,
    guestKey: key,
    status: "preparing" as const,
    error: null,
    startedAt: run,
    updatedAt: run,
  };
  let started: Row | undefined;
  if (!row) {
    [started] = await db
      .insert(meetingPreps)
      .values({
        id: crypto.randomUUID(),
        orgId: viewer.orgId,
        ownerUserId: viewer.id,
        calendarEventId: event.id,
        ...fields,
      })
      .onConflictDoNothing()
      .returning();
  } else {
    // Only if nobody started it since it was read: one run per start.
    [started] = await db
      .update(meetingPreps)
      .set(fields)
      .where(
        and(
          eq(meetingPreps.id, row.id),
          row.startedAt
            ? eq(meetingPreps.startedAt, row.startedAt)
            : isNull(meetingPreps.startedAt),
        ),
      )
      .returning();
  }
  if (!started) {
    const current = await rowFor(viewer, event.id);
    return toPrep(current!, origin);
  }
  try {
    await startRun(started.id, run);
  } catch (error) {
    console.error("[prep] couldn't queue", error);
    await finishRun(started.id, run, {
      status: "failed",
      error: "The prep couldn't be started.",
    });
    return toPrep((await rowFor(viewer, event.id))!, origin);
  }
  return toPrep(started, origin);
}

/**
 * Start the preps of the meetings coming up in the next hours that someone
 * from outside is coming to, a few at a time. Asked by the upcoming list
 * (the Mac app reads it every few minutes), so preps are ready before the
 * meeting without anyone opening them.
 */
export async function prepareAhead(
  viewer: PrepViewer,
  events: CalendarEvent[],
  { origin, startRun }: { origin: string; startRun: StartRun },
): Promise<void> {
  const now = Date.now();
  const soon = events.filter((event) => {
    const start = Date.parse(event.start);
    const end = Date.parse(event.end);
    return start - now <= AHEAD_MS && end > now;
  });
  const candidates = soon.filter((event) =>
    preparesAhead(guestsOf(event.attendees, viewer.email)),
  );
  if (candidates.length === 0) return;
  const existing = await db
    .select()
    .from(meetingPreps)
    .where(
      and(
        owned(viewer),
        inArray(
          meetingPreps.calendarEventId,
          candidates.map((event) => event.id),
        ),
      ),
    );
  const byEvent = new Map(existing.map((row) => [row.calendarEventId, row]));
  const due = candidates
    .filter((event) =>
      reasonToStart(
        byEvent.get(event.id) ?? null,
        guestKey(guestsOf(event.attendees, viewer.email)),
        { force: false, ahead: true, now },
      ),
    )
    .slice(0, AHEAD_PER_PASS);
  for (const event of due) {
    await ensurePrep(viewer, event, { ahead: true, origin, startRun });
  }
}

/** The row a run works on, if that run is still the current one. */
export async function runRow(prepId: string, run: string): Promise<Row | null> {
  const [row] = await db
    .select()
    .from(meetingPreps)
    .where(
      and(
        eq(meetingPreps.id, prepId),
        eq(meetingPreps.startedAt, run),
        eq(meetingPreps.status, "preparing"),
      ),
    );
  return row ?? null;
}

/**
 * Save what a run made, unless another run took over since (the guest list
 * changed, or the person asked again). A failed run keeps the last content.
 */
export async function finishRun(
  prepId: string,
  run: string,
  result:
    | {
        status: "ready" | "unavailable";
        content?: MeetingPrepContent;
        sources: PrepSources;
        cost: PrepCost;
      }
    | { status: "failed"; error: string },
): Promise<void> {
  const at = new Date().toISOString();
  await db
    .update(meetingPreps)
    .set(
      result.status === "failed"
        ? { status: "failed", error: result.error, updatedAt: at }
        : {
            status: result.status,
            ...(result.content
              ? { content: JSON.stringify(result.content) }
              : {}),
            sources: JSON.stringify(result.sources),
            cost: JSON.stringify(result.cost),
            error: null,
            preparedAt: at,
            updatedAt: at,
          },
    )
    .where(and(eq(meetingPreps.id, prepId), eq(meetingPreps.startedAt, run)));
}

/** The research kept for one person (public lookups only), in D1. */
export function researchCache(row: {
  orgId: string;
  ownerUserId: string;
}): ResearchCache {
  const scope = and(
    eq(prepResearch.orgId, row.orgId),
    eq(prepResearch.ownerUserId, row.ownerUserId),
  );
  return {
    async get(key) {
      const [hit] = await db
        .select({ data: prepResearch.data })
        .from(prepResearch)
        .where(and(scope, eq(prepResearch.key, key)));
      return parse(hit?.data ?? null) ?? undefined;
    },
    async set(key, value) {
      const at = new Date().toISOString();
      await db
        .insert(prepResearch)
        .values({ ...row, key, data: JSON.stringify(value), fetchedAt: at })
        .onConflictDoUpdate({
          target: [
            prepResearch.orgId,
            prepResearch.ownerUserId,
            prepResearch.key,
          ],
          set: { data: JSON.stringify(value), fetchedAt: at },
        });
    },
  };
}

/** Forget the person's lookups older than `before` (ISO). */
export async function pruneResearch(
  row: { orgId: string; ownerUserId: string },
  before: string,
): Promise<void> {
  await db
    .delete(prepResearch)
    .where(
      and(
        eq(prepResearch.orgId, row.orgId),
        eq(prepResearch.ownerUserId, row.ownerUserId),
        lt(prepResearch.fetchedAt, before),
      ),
    );
}
