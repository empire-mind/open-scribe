/**
 * Who a meeting prep is about: the calendar event's other guests, split into
 * outside guests (looked up on the web) and teammates (the person's own
 * email domain: listed, not looked up). Free of the Worker's bindings so it
 * can be tested.
 */
import type { Attendee } from "@/api/contract";

/** Personal mail domains: two people on one aren't teammates, and it names no company. */
const PERSONAL_DOMAINS = new Set([
  "gmail.com",
  "googlemail.com",
  "outlook.com",
  "hotmail.com",
  "live.com",
  "msn.com",
  "yahoo.com",
  "ymail.com",
  "icloud.com",
  "me.com",
  "mac.com",
  "aol.com",
  "proton.me",
  "protonmail.com",
  "pm.me",
  "hey.com",
  "fastmail.com",
  "gmx.com",
  "gmx.de",
  "web.de",
  "mail.com",
  "zoho.com",
  "yandex.com",
  "qq.com",
  "163.com",
]);

/** The research looks up this many outside guests at most; the rest are counted. */
export const MAX_RESEARCHED = 6;

export interface Guest {
  email: string;
  /** The calendar's name, one clean line; null when the invite has none. */
  name: string | null;
  domain: string;
  /** Same company domain as the person preparing. */
  teammate: boolean;
  /** A personal address (gmail.com, …): no company to look up. */
  personal: boolean;
}

function domainOf(email: string): string | null {
  const at = email.lastIndexOf("@");
  if (at < 1 || at === email.length - 1) return null;
  return email.slice(at + 1).toLowerCase();
}

function isPersonalDomain(domain: string): boolean {
  return PERSONAL_DOMAINS.has(domain.toLowerCase());
}

/** A calendar's rooms and resources are guests too; they aren't people. */
function isResource(domain: string): boolean {
  return (
    domain === "calendar.google.com" || domain.endsWith(".calendar.google.com")
  );
}

/** The calendar's name as one line of text (it's typed by whoever sent the invite). */
function cleanName(name: string | null | undefined): string | null {
  const clean = (name ?? "")
    .replace(/[\p{Cc}\p{Cf}]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
  return clean || null;
}

/**
 * The other guests, each once, rooms left out. `selfEmail` is the person
 * preparing (the invite's `self` guest wins over it).
 */
export function guestsOf(attendees: Attendee[], selfEmail: string): Guest[] {
  const self =
    attendees.find((attendee) => attendee.self && attendee.email)?.email ??
    selfEmail;
  const selfAddress = self.trim().toLowerCase();
  const selfDomain = domainOf(selfAddress);
  const companyDomain =
    selfDomain && !isPersonalDomain(selfDomain) ? selfDomain : null;
  const seen = new Set<string>([selfAddress]);
  const guests: Guest[] = [];
  for (const attendee of attendees) {
    if (attendee.self) continue;
    const email = attendee.email?.trim().toLowerCase();
    if (!email || seen.has(email)) continue;
    const domain = domainOf(email);
    if (!domain || isResource(domain)) continue;
    seen.add(email);
    guests.push({
      email,
      name: cleanName(attendee.name),
      domain,
      teammate: companyDomain !== null && domain === companyDomain,
      personal: isPersonalDomain(domain),
    });
  }
  return guests;
}

/**
 * The guest list a prep was made for, to tell when it changed: the other
 * guests' addresses, sorted.
 */
export function guestKey(guests: Guest[]): string {
  return guests
    .map((guest) => guest.email)
    .sort()
    .join(",");
}

/** Worth preparing ahead, unasked: someone from outside is coming. */
export function preparesAhead(guests: Guest[]): boolean {
  return guests.some((guest) => !guest.teammate);
}
