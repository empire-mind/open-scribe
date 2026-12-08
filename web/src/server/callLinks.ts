/**
 * An event's call link, for "Join & take notes". Free of the Worker's
 * bindings so it can be tested.
 *
 * Google's conference data comes first (Meet, or a Zoom or Teams add-on).
 * Without it, the link the organiser pasted: Calendly and most invites from
 * outside put a Zoom or Teams link in the location or the description. Only
 * links shaped like a way into a call count, so an invite's other links
 * (reschedule, dial-in numbers, "Meeting options", an agenda) never do.
 */

/** Google's event, the fields a call link can be in. */
interface EventWithLinks {
  hangoutLink?: string;
  location?: string;
  description?: string;
  conferenceData?: {
    entryPoints?: { entryPointType?: string; uri?: string }[];
  };
}

/** The event's call link (https only), or null. */
export function conferenceUrlOf(event: EventWithLinks): string | null {
  return (
    httpsOnly(
      event.hangoutLink ??
        event.conferenceData?.entryPoints?.find(
          (entry) => entry.entryPointType === "video",
        )?.uri,
    ) ??
    callLinkIn(event.location) ??
    callLinkIn(event.description)
  );
}

/**
 * A call link, only when it is https: whoever made the event wrote it, and
 * the web page and the Mac app both open it.
 */
function httpsOnly(url: string | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).protocol === "https:" ? url : null;
  } catch {
    return null;
  }
}

/** Descriptions are at most a few KB; never scan more than this. */
const MAX_TEXT_CHARS = 50_000;

/**
 * An https URL in plain text, HTML (`href="…"`) or an Outlook body
 * (`text<https://…>`): it ends at a space, a quote, or a bracket.
 */
const URL_IN_TEXT = /https:\/\/[^\s<>"'`()[\]{}|\\^]+/gi;

/** The first call link in a location or description, or null. */
export function callLinkIn(text: string | undefined): string | null {
  if (!text) return null;
  for (const match of text.slice(0, MAX_TEXT_CHARS).matchAll(URL_IN_TEXT)) {
    const raw = match[0]
      // An HTML description escapes the & between query parameters.
      .replace(/&(?:amp|#0*38|#x0*26);/gi, "&")
      // Punctuation after a link in a sentence or Markdown isn't part of it.
      .replace(/[.,;:!?*_~]+$/, "");
    const link = callLink(raw);
    if (link) return link;
  }
  return null;
}

function callLink(raw: string, unwrapped = false): string | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.username || url.password) return null;
  const inner = unwrapped ? null : redirectTarget(url);
  if (inner) return callLink(inner, true);
  return CALL_LINKS.some((isCall) => isCall(url)) ? url.href : null;
}

/**
 * The link inside a redirect that wraps it: Google's (descriptions copied
 * in Google Calendar or from Gmail) and Outlook's Safe Links (invites from
 * Microsoft 365). The call opens without the detour.
 */
function redirectTarget(url: URL): string | null {
  const host = url.hostname;
  if (
    (host === "www.google.com" || host === "google.com") &&
    url.pathname === "/url"
  ) {
    return url.searchParams.get("q") ?? url.searchParams.get("url");
  }
  if (host.endsWith(".safelinks.protection.outlook.com")) {
    return url.searchParams.get("url");
  }
  return null;
}

/** The host is this domain or one under it. */
function on(host: string, domain: string): boolean {
  return host === domain || host.endsWith(`.${domain}`);
}

/** Whereby pages that aren't rooms. */
const WHEREBY_PAGES = new Set([
  "information",
  "user",
  "org",
  "login",
  "signup",
  "pricing",
  "blog",
  "help",
  "download",
  "embedded",
  "terms",
  "privacy",
]);

/** Each provider's link into a call; anything else on their sites isn't. */
const CALL_LINKS: ((url: URL) => boolean)[] = [
  // Zoom: a meeting, webinar or personal room, also on a company's
  // subdomain (acme.zoom.us) and ZoomGov. Not the local dial-in numbers
  // (/u/…), a registration or a download.
  ({ hostname: h, pathname: p }) =>
    (on(h, "zoom.us") || on(h, "zoomgov.com")) &&
    /^\/(?:(?:j|w|my)\/[\w.-]+|wc\/(?:join\/)?\d+)/.test(p),
  // Microsoft Teams: a meeting (the long meetup-join link or the short
  // /meet/ one), for work, personal and government accounts. Not "Meeting
  // options", the dial-in pages or "Need help?".
  ({ hostname: h, pathname: p }) =>
    (on(h, "teams.microsoft.com") ||
      on(h, "teams.cloud.microsoft") ||
      on(h, "teams.live.com") ||
      on(h, "teams.microsoft.us")) &&
    /^\/(?:l\/meetup-join|meet)\/./.test(p),
  // Google Meet: a meeting code, or a lookup link.
  ({ hostname: h, pathname: p }) =>
    h === "meet.google.com" &&
    /^\/(?:[a-z]{3}-[a-z]{4}-[a-z]{3}|lookup\/[\w-]+)\/?$/i.test(p),
  // Webex: a meeting (…/j.php?MTID=…), a personal room (/meet/…), or the
  // join service, on the company's site. Not webex.com's own pages.
  ({ hostname: h, pathname: p }) =>
    on(h, "webex.com") &&
    !/^(?:www\.|help\.)?webex\.com$/.test(h) &&
    /(?:^|\/)j\.php$|^\/meet\/.|^\/wbxmjs\/joinservice\/|\/join\//i.test(p),
  // Whereby: a room, also on a company's subdomain.
  ({ hostname: h, pathname: p }) =>
    on(h, "whereby.com") &&
    /^\/[\w-]+\/?$/.test(p) &&
    !WHEREBY_PAGES.has(p.split("/")[1]!.toLowerCase()),
  // Around: a room.
  ({ hostname: h, pathname: p }) => on(h, "around.co") && /^\/r\/./.test(p),
  // Jitsi Meet, and 8x8's (Jitsi as a Service): a room.
  ({ hostname: h, pathname: p }) =>
    (h === "meet.jit.si" && /^\/[^/]+\/?$/.test(p)) ||
    (h === "8x8.vc" && /^\/[^/]+\/[^/]+/.test(p)),
  // GoTo Meeting: a meeting or a personal room.
  ({ hostname: h, pathname: p }) =>
    (h === "meet.goto.com" && /^\/[^/]+/.test(p)) ||
    (on(h, "gotomeeting.com") && /^\/join\/\d+/.test(p)),
  // RingCentral: a video meeting.
  ({ hostname: h, pathname: p }) =>
    (h === "v.ringcentral.com" && /^\/join\/\d+/.test(p)) ||
    (h === "meetings.ringcentral.com" && /^\/j\/\d+/.test(p)),
  // FaceTime: a link to a call.
  ({ hostname: h, pathname: p }) => h === "facetime.apple.com" && p === "/join",
  // Slack: a huddle.
  ({ hostname: h, pathname: p }) =>
    h === "app.slack.com" && /^\/huddle\/T\w+\/\w+/.test(p),
];
