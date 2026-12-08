import {
  ConfigurationError,
  connectUrl,
  gatewayRefusal,
  gatewayUrl,
  integrationFetch,
  integrationStatus,
  isAdmin,
  type EveryAppUser,
  type OAuthClientIntegrationStatus,
} from "@every-app/sdk/server";
import { env } from "cloudflare:workers";
import type {
  CalendarEvent,
  CalendarProblem,
  CalendarProblemReason,
  CalendarStatus,
} from "@/api/contract";
import { conferenceUrlOf } from "./callLinks";

const PROVIDER = "google-workspace";

/**
 * Where connecting Google from the Mac app ends: a page that hands the
 * person back to the app (src/routes/mac.calendar-connected.tsx).
 */
export function macCalendarReturn(request: Request): string {
  return new URL("/mac/calendar-connected", request.url).toString();
}

/**
 * Who reads the status: whether they manage the workspace, and for those who
 * do, the Gateway page a Google client is added on.
 */
function viewer(user: EveryAppUser | undefined): {
  admin?: boolean;
  providersUrl?: string | null;
} {
  if (!user) return {};
  const admin = isAdmin(user);
  let providersUrl: string | null = null;
  if (admin) {
    try {
      providersUrl = gatewayUrl(env, "/admin/providers");
    } catch {
      // No GATEWAY_URL (local dev): there is no page to send them to.
    }
  }
  return { admin, providersUrl };
}

/**
 * Whether this person's Google Calendar is reachable, and when it isn't, why
 * and who fixes it; never calls Google. `user` is who asks.
 */
export async function calendarStatus(
  request: Request,
  returnTo: string,
  user?: EveryAppUser,
): Promise<CalendarStatus> {
  const who = viewer(user);
  let status: OAuthClientIntegrationStatus;
  try {
    status = (await integrationStatus({
      env,
      provider: PROVIDER,
      for: request,
    })) as OAuthClientIntegrationStatus;
  } catch (error) {
    // No Gateway binding and nothing in .dev.vars: local dev without Google.
    if (error instanceof ConfigurationError) {
      return { ...who, available: false, reason: "no_gateway", setup: null };
    }
    throw error;
  }
  // The Scribe registered on the Gateway doesn't list Google (a deploy from
  // before the calendar): only deploying again changes that.
  if (!status.requested) {
    return { ...who, available: false, reason: "not_listed", setup: null };
  }
  // The Gateway holds no Google client. `setup` is its sentence on how.
  if (!status.configured) {
    return {
      ...who,
      available: false,
      reason: "not_configured",
      setup: status.setup ?? null,
    };
  }
  const connection = status.connection ?? null;
  if (connection?.ready) return { ...who, available: true, connected: true };
  return {
    ...who,
    available: true,
    connected: false,
    reconnect: Boolean(connection),
    connectUrl: connectUrl({ env, provider: PROVIDER, returnTo }),
    missingScopes: [...(connection?.missingScopes ?? [])],
  };
}

/** Google's event, the fields we read. */
interface GoogleEvent {
  id: string;
  summary?: string;
  status?: string;
  start?: { dateTime?: string; date?: string };
  end?: { dateTime?: string; date?: string };
  attendees?: { email?: string; displayName?: string; self?: boolean }[];
  hangoutLink?: string;
  location?: string;
  description?: string;
  conferenceData?: {
    entryPoints?: { entryPointType?: string; uri?: string }[];
  };
}

/**
 * The person's upcoming events from their primary calendar. The Gateway puts
 * the held token on the call; this Worker never sees it. Throws a
 * `CalendarError` the API turns into its status.
 */
export async function upcomingEvents(
  request: Request,
  hours: number,
): Promise<CalendarEvent[]> {
  const fetchGoogle = integrationFetch({
    env,
    provider: PROVIDER,
    for: request,
  });
  const now = new Date();
  const url = new URL(
    "https://www.googleapis.com/calendar/v3/calendars/primary/events",
  );
  url.searchParams.set("timeMin", now.toISOString());
  url.searchParams.set(
    "timeMax",
    new Date(now.getTime() + hours * 3_600_000).toISOString(),
  );
  url.searchParams.set("singleEvents", "true");
  url.searchParams.set("orderBy", "startTime");
  url.searchParams.set("maxResults", "100");
  const response = await fetchGoogle(url);
  const refused = await gatewayRefusal(response);
  if (refused) {
    throw new CalendarError(
      refused.code,
      refused.status,
      refusalReason(refused.code),
      refused.setup ?? refused.message ?? null,
    );
  }
  if (!response.ok) {
    const said = googleError(await response.json().catch(() => null));
    throw new CalendarError(
      "google_error",
      response.status,
      googleReason(response.status, said.reasons),
      said.message,
    );
  }
  const body = (await response.json()) as { items?: GoogleEvent[] };
  return (body.items ?? [])
    .filter((event) => event.status !== "cancelled" && event.start?.dateTime)
    .map(toEvent);
}

/**
 * One event of the person's primary calendar, by its id; null when it isn't
 * there (deleted, cancelled, or an all-day event). Throws a `CalendarError`
 * as `upcomingEvents` does.
 */
export async function calendarEvent(
  request: Request,
  eventId: string,
): Promise<CalendarEvent | null> {
  const fetchGoogle = integrationFetch({
    env,
    provider: PROVIDER,
    for: request,
  });
  const response = await fetchGoogle(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(eventId)}`,
  );
  const refused = await gatewayRefusal(response);
  if (refused) {
    throw new CalendarError(
      refused.code,
      refused.status,
      refusalReason(refused.code),
      refused.setup ?? refused.message ?? null,
    );
  }
  if (response.status === 404 || response.status === 410) return null;
  if (!response.ok) {
    const said = googleError(await response.json().catch(() => null));
    throw new CalendarError(
      "google_error",
      response.status,
      googleReason(response.status, said.reasons),
      said.message,
    );
  }
  const event = (await response.json()) as GoogleEvent;
  if (event.status === "cancelled" || !event.start?.dateTime) return null;
  return toEvent(event);
}

function toEvent(event: GoogleEvent): CalendarEvent {
  return {
    id: event.id,
    title: event.summary ?? "(no title)",
    start: event.start!.dateTime!,
    end: event.end?.dateTime ?? event.start!.dateTime!,
    attendees: (event.attendees ?? []).map((a) => ({
      email: a.email ?? null,
      name: a.displayName ?? null,
      self: a.self === true,
    })),
    conferenceUrl: conferenceUrlOf(event),
    location: event.location ?? null,
  };
}

/** What a Gateway refusal on the events call means for the person. */
export function refusalReason(code: string): CalendarProblemReason {
  // The Gateway holds no usable connection any more (revoked at Google, or
  // the refresh token stopped working): connecting again is the way out.
  if (code === "integration_not_connected") return "reconnect";
  if (
    code === "integration_not_configured" ||
    code === "integration_not_available_hosted"
  ) {
    return "not_configured";
  }
  if (code === "capability_not_requested") return "not_listed";
  return "unreachable";
}

/**
 * What Google's own refusal means. 403 `accessNotConfigured`: the Calendar
 * API is off in the Google Cloud project the workspace's client belongs to,
 * which only an admin changes there. 401, or a 403 for scope: the token no
 * longer covers the calendar, so the person connects again.
 */
export function googleReason(
  status: number,
  reasons: readonly string[],
): CalendarProblemReason {
  const has = (...names: string[]) =>
    names.some((name) => reasons.includes(name));
  if (has("accessNotConfigured", "SERVICE_DISABLED")) return "api_disabled";
  if (has("insufficientPermissions", "ACCESS_TOKEN_SCOPE_INSUFFICIENT")) {
    return "scope";
  }
  if (status === 401 || has("authError", "ACCESS_TOKEN_EXPIRED")) {
    return "reconnect";
  }
  return "unreachable";
}

/** The reasons and the sentence in Google's error body, as far as it has them. */
export function googleError(body: unknown): {
  reasons: string[];
  message: string | null;
} {
  const error = record(record(body)?.["error"]);
  if (!error) return { reasons: [], message: null };
  const reasons = [...list(error["errors"]), ...list(error["details"])].flatMap(
    (entry) => {
      const reason = record(entry)?.["reason"];
      return typeof reason === "string" ? [reason] : [];
    },
  );
  const message = error["message"];
  return {
    reasons,
    // One line, short: it is shown to a person as Google's own words.
    message:
      typeof message === "string" && message.trim()
        ? message.replace(/\s+/g, " ").trim().slice(0, 300)
        : null,
  };
}

const record = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

/** A `CalendarError` as /api/v1 answers it: what is wrong and what changes it. */
export function calendarProblem(
  error: CalendarError,
  returnTo: string,
): CalendarProblem {
  let link: string | null = null;
  if (error.reason === "reconnect" || error.reason === "scope") {
    try {
      link = connectUrl({ env, provider: PROVIDER, returnTo });
    } catch {
      // No GATEWAY_URL (local dev): nothing to connect to.
    }
  }
  return { reason: error.reason, detail: error.detail, connectUrl: link };
}

export class CalendarError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
    readonly reason: CalendarProblemReason = "unreachable",
    /** The Gateway's or Google's own sentence. */
    readonly detail: string | null = null,
  ) {
    super(`calendar: ${code}`);
  }
}
