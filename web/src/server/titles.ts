/**
 * Meeting titles the Mac app makes up, and the real one the notes model
 * writes in their place. Free of the Worker's bindings so it can be tested.
 */

/**
 * "Meeting at 9:56 PM": what the Mac app names a meeting started with no
 * calendar event and no title typed (⌘N, or a link it can't match to an
 * event): `toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })`,
 * so "21:56", "9:56 p.m.", "오후 9:56", "21 h 56" or "٩:٥٦ م" by locale.
 */
const MEETING_AT =
  /^Meeting at (?:[\p{L}.]{1,4}\s?)?\p{Nd}{1,2}\s?[:.h]\s?\p{Nd}{2}(?:\s?[\p{L}.]{1,5})?$/u;

/**
 * "Zoom call": what it names one started from "Record this call?", after
 * the call app the helper saw take the microphone. These are the helper's
 * names (CallApps.known in the Every App repo's CallDetection.swift).
 */
const APP_CALL =
  /^(?:Zoom|Microsoft Teams|Slack|FaceTime|Webex|Discord|Google Chrome|Arc|Safari|Microsoft Edge|Firefox|Brave) call$/;

/**
 * Whether a new meeting's title is a stand-in to replace. The client says so
 * (`placeholderTitle`) when it knows; Mac builds that don't are recognised
 * by the titles they make up, never for a calendar event's title.
 */
export function isPlaceholderTitle(input: {
  title: string;
  placeholderTitle?: boolean;
  calendarEventId?: string | null;
}): boolean {
  if (input.placeholderTitle !== undefined) return input.placeholderTitle;
  if (input.calendarEventId) return false;
  const title = input.title.trim();
  return MEETING_AT.test(title) || APP_CALL.test(title);
}

const MAX_TITLE_CHARS = 80;

/** Titles that say nothing, which a placeholder isn't replaced with. */
const EMPTY_TITLE =
  /^(?:meeting|call|chat|sync|discussion|conversation|untitled|no title|n\/a|none)$/i;

/**
 * The model's title made safe to show: one line, no Markdown or quotes
 * around it, no trailing full stop, at most 80 characters (cut at a word).
 * Null when nothing useful is left.
 */
export function cleanTitle(raw: string): string | null {
  let title = raw
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^[*_`#\s]+|[*_`\s]+$/g, "")
    .replace(/^["'“”‘’«»]+|["'“”‘’«»]+$/g, "")
    .replace(/(?<!\.)\.$/, "")
    .trim();
  if (title.length > MAX_TITLE_CHARS) {
    const cut = title.slice(0, MAX_TITLE_CHARS + 1);
    const space = cut.lastIndexOf(" ");
    title = (space > 20 ? cut.slice(0, space) : cut.slice(0, MAX_TITLE_CHARS))
      .replace(/[\s,;:–—-]+$/, "")
      .trim();
  }
  if (!title || EMPTY_TITLE.test(title)) return null;
  if (isPlaceholderTitle({ title })) return null;
  return title;
}

/** "Title: …" as the first line, bold or as a heading or not. */
const TITLE_LINE =
  /^(?:#{1,6}\s*)?(?:\*\*|__)?Title(?:\*\*|__)?\s*:\s*(?:\*\*|__)?(.*?)(?:\*\*|__)?\s*$/i;

/**
 * Split the model's answer into the title it was asked to put on the first
 * line and the notes after it. When the first line isn't a title, the
 * answer is all notes and there is no title.
 */
export function splitTitle(answer: string): {
  title: string | null;
  notes: string;
} {
  const trimmed = answer.trim();
  const newline = trimmed.indexOf("\n");
  const first = newline === -1 ? trimmed : trimmed.slice(0, newline);
  const match = TITLE_LINE.exec(first);
  if (!match) return { title: null, notes: trimmed };
  return {
    title: cleanTitle(match[1] ?? ""),
    notes: newline === -1 ? "" : trimmed.slice(newline + 1).trim(),
  };
}
