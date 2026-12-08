/**
 * The person's recent mail with a meeting's guests, read from Gmail through
 * the Gateway (`gmail.readonly` on the person's own Google connection). The
 * text goes to the AI proxy alone, to be summed up; none of it is stored, and
 * none of it ever goes to Context.dev. Free of the Worker's bindings: the
 * caller passes the fetch.
 */
import { gatewayRefusal } from "@every-app/sdk/server";
import { z } from "zod";
import type { Guest } from "./guests";

const GMAIL = "https://gmail.googleapis.com/gmail/v1/users/me";
/** Threads read per prep, at most. */
const MAX_THREADS = 8;
/** The last few messages of a thread are what matter. */
const MESSAGES_PER_THREAD = 4;
const MESSAGE_CHARS = 1_500;
/** Gmail's query takes so many addresses before it gets unwieldy. */
const MAX_ADDRESSES = 12;

export interface MailMessage {
  from: string;
  to: string;
  /** YYYY-MM-DD. */
  date: string;
  text: string;
}

export interface MailThread {
  id: string;
  subject: string;
  /** The thread in Gmail, for the person's own account. */
  url: string;
  messages: MailMessage[];
}

/** Gmail can't be read: not connected, not allowed, or Google refused. */
export class MailUnavailable extends Error {
  constructor(
    message: string,
    readonly notConnected: boolean,
  ) {
    super(message);
  }
}

/** Gmail's search, one address group: from, to or cc any of them. */
function anyOf(emails: string[]): string {
  const terms = emails
    .slice(0, MAX_ADDRESSES)
    .flatMap((email) => [`from:${email}`, `to:${email}`, `cc:${email}`]);
  return `{${terms.join(" ")}}`;
}

/** An event title Gmail can search as a phrase, or null when it's too generic to help. */
export function titleQuery(title: string): string | null {
  const clean = title
    .replace(/["{}()]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const words = clean.split(" ").filter((word) => /\p{L}/u.test(word));
  if (words.length < 3 || clean.length < 12) return null;
  return `"${clean.slice(0, 120)}"`;
}

/**
 * The Gmail searches for a prep: threads with the outside guests over the
 * last year; with only teammates, the last month with them; and threads
 * that name the meeting, over the last 90 days.
 */
export function mailQueries(
  guests: Guest[],
  title: string,
): { q: string; max: number }[] {
  const outside = guests.filter((guest) => !guest.teammate);
  const queries: { q: string; max: number }[] = [];
  if (outside.length > 0) {
    queries.push({
      q: `${anyOf(outside.map((guest) => guest.email))} newer_than:365d`,
      max: 6,
    });
  } else if (guests.length > 0) {
    queries.push({
      q: `${anyOf(guests.map((guest) => guest.email))} newer_than:30d`,
      max: 5,
    });
  }
  const named = titleQuery(title);
  if (named) queries.push({ q: `${named} newer_than:90d`, max: 3 });
  return queries;
}

const listSchema = z.object({
  threads: z.array(z.object({ id: z.string() })).catch([]),
});

interface Part {
  mimeType?: string;
  body?: { data?: string };
  parts?: Part[];
  headers?: { name: string; value: string }[];
}

const threadSchema = z.object({
  id: z.string(),
  messages: z
    .array(
      z.object({
        internalDate: z.string().optional(),
        payload: z.custom<Part>((value) => typeof value === "object"),
      }),
    )
    .catch([]),
});

function header(part: Part, name: string): string {
  return (
    part.headers?.find(
      (entry) => entry.name.toLowerCase() === name.toLowerCase(),
    )?.value ?? ""
  );
}

function decode(data: string): string {
  const base64 = data.replaceAll("-", "+").replaceAll("_", "/");
  const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

function findPart(part: Part, mimeType: string): Part | null {
  if (part.mimeType === mimeType && part.body?.data) return part;
  for (const child of part.parts ?? []) {
    const found = findPart(child, mimeType);
    if (found) return found;
  }
  return null;
}

function htmlToText(html: string): string {
  return html
    .replace(/<(style|script)[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>|<\/(p|div|li|tr)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"');
}

/**
 * What a message says itself: its plain text (or its HTML as text), without
 * the earlier messages it quotes, cut to `MESSAGE_CHARS`.
 */
export function messageText(payload: Part): string {
  const plain = findPart(payload, "text/plain");
  const html = plain ? null : findPart(payload, "text/html");
  const raw = plain
    ? decode(plain.body!.data!)
    : html
      ? htmlToText(decode(html.body!.data!))
      : "";
  const kept: string[] = [];
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    // The quoted history starts here.
    if (
      /^On .{4,200}wrote:$/.test(trimmed) ||
      /^-{2,}\s*Original Message\s*-{2,}$/i.test(trimmed) ||
      /^-{2,}\s*Forwarded message\s*-{2,}$/i.test(trimmed) ||
      (/^From: /.test(trimmed) && kept.length > 0)
    ) {
      break;
    }
    if (trimmed.startsWith(">")) continue;
    kept.push(trimmed);
  }
  return kept
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, MESSAGE_CHARS);
}

function threadUrl(id: string, account: string): string {
  return `https://mail.google.com/mail/?authuser=${encodeURIComponent(account)}#all/${encodeURIComponent(id)}`;
}

async function gmail(fetchGoogle: typeof fetch, url: string): Promise<unknown> {
  const response = await fetchGoogle(url, {
    signal: AbortSignal.timeout(20_000),
  });
  const refused = await gatewayRefusal(response);
  if (refused) {
    throw new MailUnavailable(
      refused.message,
      refused.code === "integration_not_connected",
    );
  }
  if (response.status === 401 || response.status === 403) {
    throw new MailUnavailable(
      "Google refused to read the mail. The Gmail API may be off in the Gateway's Google Cloud project.",
      false,
    );
  }
  if (!response.ok) {
    throw new MailUnavailable(`Gmail answered ${response.status}.`, false);
  }
  return response.json();
}

/**
 * The threads with the guests, newest first, each with its last few
 * messages. `account` is the person's address, for the Gmail links.
 */
export async function readMail(
  fetchGoogle: typeof fetch,
  guests: Guest[],
  title: string,
  account: string,
): Promise<MailThread[]> {
  const ids: string[] = [];
  for (const { q, max } of mailQueries(guests, title)) {
    const url = new URL(`${GMAIL}/threads`);
    url.searchParams.set("q", q);
    url.searchParams.set("maxResults", String(max));
    const listed = listSchema.safeParse(await gmail(fetchGoogle, url.href));
    for (const thread of listed.success ? listed.data.threads : []) {
      if (!ids.includes(thread.id)) ids.push(thread.id);
    }
  }
  const threads = await Promise.all(
    ids.slice(0, MAX_THREADS).map(async (id) => {
      const body = threadSchema.safeParse(
        await gmail(
          fetchGoogle,
          `${GMAIL}/threads/${encodeURIComponent(id)}?format=full`,
        ),
      );
      if (!body.success || body.data.messages.length === 0) return null;
      const messages = body.data.messages;
      const first = messages[0]!.payload;
      return {
        id,
        subject: header(first, "Subject").slice(0, 200) || "(no subject)",
        url: threadUrl(id, account),
        messages: messages.slice(-MESSAGES_PER_THREAD).map((message) => ({
          from: header(message.payload, "From").slice(0, 200),
          to: [header(message.payload, "To"), header(message.payload, "Cc")]
            .filter(Boolean)
            .join(", ")
            .slice(0, 300),
          date: new Date(Number(message.internalDate ?? 0))
            .toISOString()
            .slice(0, 10),
          text: messageText(message.payload),
        })),
      } satisfies MailThread;
    }),
  );
  return threads
    .filter((thread) => thread !== null)
    .sort((a, b) =>
      b.messages.at(-1)!.date.localeCompare(a.messages.at(-1)!.date),
    );
}
