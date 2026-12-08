/**
 * The web research for a meeting prep, with Context.dev through the Gateway
 * (the key stays there). Only public identifiers go out: a guest's address,
 * their name from the invite and their company's domain; never anything from
 * the person's mail. Free of the Worker's bindings: the caller passes the
 * fetch (`integrationFetch`) and the cache.
 *
 * Per outside guest (list prices, Context.dev, 2026-12):
 * - people/enrich by address, name and domain: 20 credits when it matches,
 *   nothing when it doesn't. Kept for 30 days.
 * - brand/retrieve by domain, once per company: 10 credits. Kept for 30 days.
 * - news/search on the company's domain, 5 newest of the last 120 days: 1.
 * - web/search for "Their Name" and the company, 5 results: 1.
 */
import { gatewayRefusal } from "@every-app/sdk/server";
import { z } from "zod";
import type { Guest } from "./guests";

const API = "https://api.context.dev/v1";
/** Context.dev ties a profile to an address only above this score (as OpenCRM). */
const MATCH_FLOOR = 70;
/** Context.dev gives up on a slow lookup after this. */
const LOOKUP_TIMEOUT_MS = 30_000;
/** Free plan: two requests in flight for the whole organization. */
const IN_FLIGHT = 2;
const NEWS_DAYS = 120;
export const RESEARCH_TTL_MS = 30 * 24 * 3_600_000;

/** A page or lookup the model may cite, by its id in the prompt. */
export interface ResearchSource {
  title: string;
  url: string | null;
  /** What it says, for the model: one paragraph at most. */
  text: string;
  /** YYYY-MM-DD, for news. */
  date: string | null;
}

/** What Context.dev's people lookup matched on a guest's address. */
export interface PersonMatch {
  score: number;
  fullName: string | null;
  title: string | null;
  organization: string | null;
  organizationDomain: string | null;
  location: string | null;
  bio: string | null;
  profileUrl: string | null;
  /** Earlier roles, "Title at Company (2019–2022)". */
  earlier: string[];
}

export interface CompanyFacts {
  name: string;
  domain: string;
  about: string | null;
  industry: string | null;
  employees: string | null;
  location: string | null;
}

export interface GuestResearch {
  guest: Guest;
  match: PersonMatch | null;
  company: CompanyFacts | null;
  /** The company's recent news, newest first. */
  news: ResearchSource[];
  /** Web results for their name and company. */
  web: ResearchSource[];
  /** Why there is nothing on them, when nothing was looked up. */
  skipped: string | null;
}

/** Cached lookups: kept per person, read before Context.dev is called. */
export interface ResearchCache {
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown): Promise<void>;
}

/** Context.dev refused in a way no other call will get past (no key, no credits). */
export class ResearchUnavailable extends Error {}

type Answer =
  | { ok: true; body: unknown }
  | { ok: false; status: number; code: string | null };

/** Context.dev's calls, two in flight at a time, with the credits they spent. */
export class ContextClient {
  credits = 0;
  private active = 0;
  private waiting: (() => void)[] = [];

  constructor(
    private readonly fetcher: typeof fetch,
    private readonly sleep = (ms: number) =>
      new Promise((resolve) => setTimeout(resolve, ms)),
  ) {}

  async post(path: string, body: Record<string, unknown>): Promise<Answer> {
    await this.acquire();
    try {
      for (let attempt = 0; ; attempt++) {
        const answer = await this.once(path, body);
        // Over the concurrency limit (another app shares the key): not billed, wait once.
        if (!answer.ok && answer.status === 429 && attempt === 0) {
          await this.sleep(1_500 + Math.random() * 1_000);
          continue;
        }
        return answer;
      }
    } finally {
      this.release();
    }
  }

  private async once(
    path: string,
    body: Record<string, unknown>,
  ): Promise<Answer> {
    let response: Response;
    try {
      response = await this.fetcher(`${API}${path}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(LOOKUP_TIMEOUT_MS + 10_000),
      });
    } catch {
      return { ok: false, status: 0, code: "timeout" };
    }
    const refused = await gatewayRefusal(response);
    if (refused) {
      // No key on the Gateway, or the app doesn't list Context.dev.
      throw new ResearchUnavailable(
        "Context.dev isn't set up on this Every App Gateway.",
      );
    }
    const json: unknown = await response.json().catch(() => null);
    this.credits += creditsOf(json);
    if (response.ok) return { ok: true, body: json };
    const code = errorCode(json);
    if (response.status === 402 || code === "USAGE_EXCEEDED") {
      throw new ResearchUnavailable("Context.dev is out of credits.");
    }
    if (response.status === 401 || code === "DISABLED") {
      throw new ResearchUnavailable("Context.dev refused the Gateway's key.");
    }
    return { ok: false, status: response.status, code };
  }

  private async acquire() {
    if (this.active < IN_FLIGHT) {
      this.active++;
      return;
    }
    await new Promise<void>((resolve) => this.waiting.push(resolve));
  }

  private release() {
    const next = this.waiting.shift();
    if (next) next();
    else this.active--;
  }
}

function creditsOf(body: unknown): number {
  const parsed = z
    .object({
      key_metadata: z.object({ credits_consumed: z.number() }).partial(),
    })
    .safeParse(body);
  return parsed.success ? (parsed.data.key_metadata.credits_consumed ?? 0) : 0;
}

function errorCode(body: unknown): string | null {
  const parsed = z.object({ error_code: z.string() }).safeParse(body);
  return parsed.success ? parsed.data.error_code : null;
}

const text = z.string().trim().min(1).nullable().optional().catch(null);

const roleSchema = z
  .object({
    title: text,
    organization: z
      .object({ name: text, domain: text })
      .nullable()
      .optional()
      .catch(null),
    start_date: z
      .object({ year: z.number() })
      .nullable()
      .optional()
      .catch(null),
    end_date: z.object({ year: z.number() }).nullable().optional().catch(null),
  })
  .catch({});

const matchSchema = z.object({
  status: z.literal("candidate"),
  score: z.number(),
  person: z.object({
    name: z.object({ full: text }).nullable().optional().catch(null),
    bio: text,
    location: z.object({ display: text }).nullable().optional().catch(null),
    social_urls: z.array(z.string()).catch([]),
    current_role: roleSchema.nullable().optional().catch(null),
    experience: z.array(roleSchema).catch([]),
  }),
});

const brandSchema = z.object({
  title: text,
  description: text,
  slogan: text,
  industries: z
    .object({
      eic: z
        .array(z.object({ industry: text, subindustry: text }).catch({}))
        .catch([]),
    })
    .nullable()
    .optional()
    .catch(null),
  employees: z.object({ range: text }).nullable().optional().catch(null),
  address: z
    .object({ city: text, country: text })
    .nullable()
    .optional()
    .catch(null),
});

const newsSchema = z.object({
  data: z
    .array(
      z
        .object({
          url: z.string().url(),
          title: z.string(),
          description: text,
          published_at: text,
          source: z.object({ name: text }).nullable().optional().catch(null),
        })
        .nullable()
        .catch(null),
    )
    .catch([]),
});

const webSchema = z.object({
  results: z
    .array(
      z
        .object({
          url: z.string().url(),
          title: z.string(),
          description: z.string().catch(""),
        })
        .nullable()
        .catch(null),
    )
    .catch([]),
});

/** First and last name from the invite's display name, when it has both. */
function splitName(
  name: string | null,
): { first: string; last: string } | null {
  const parts = (name ?? "").split(" ").filter((part) => /\p{L}/u.test(part));
  if (parts.length < 2) return null;
  return {
    first: parts[0]!.slice(0, 100),
    last: parts[parts.length - 1]!.slice(0, 100),
  };
}

function linkedin(urls: string[]): string | null {
  return (
    urls.find((url) => {
      try {
        const { protocol, hostname } = new URL(url);
        return (
          protocol === "https:" &&
          (hostname === "linkedin.com" || hostname.endsWith(".linkedin.com"))
        );
      } catch {
        return false;
      }
    }) ?? null
  );
}

function years(role: z.infer<typeof roleSchema>): string {
  const from = role.start_date?.year;
  const to = role.end_date?.year;
  if (from && to) return ` (${from}–${to})`;
  if (from) return ` (from ${from})`;
  return "";
}

/** Null when nobody matched; undefined when the lookup failed (not kept). */
async function lookUpPerson(
  client: ContextClient,
  guest: Guest,
): Promise<PersonMatch | null | undefined> {
  const name = splitName(guest.name);
  const answer = await client.post("/people/enrich", {
    email: guest.email,
    ...(name ? { name } : {}),
    company: { domain: guest.domain },
    timeoutOpts: { milliseconds: LOOKUP_TIMEOUT_MS, behavior: "fail" },
  });
  // 400, 404, 422: not enough to go on, or no such person.
  if (!answer.ok)
    return [400, 404, 422].includes(answer.status) ? null : undefined;
  const parsed = matchSchema.safeParse(
    (answer.body as { match?: unknown } | null)?.match,
  );
  if (!parsed.success || parsed.data.score < MATCH_FLOOR) return null;
  const { person, score } = parsed.data;
  const role = person.current_role;
  return {
    score,
    fullName: person.name?.full ?? null,
    title: role?.title ?? null,
    organization: role?.organization?.name ?? null,
    organizationDomain: role?.organization?.domain ?? null,
    location: person.location?.display ?? null,
    bio: person.bio?.slice(0, 600) ?? null,
    profileUrl: linkedin(person.social_urls),
    earlier: person.experience
      .filter((entry) => entry.title && entry.organization?.name)
      .filter((entry) => entry.end_date)
      .slice(0, 3)
      .map(
        (entry) =>
          `${entry.title} at ${entry.organization!.name}${years(entry)}`,
      ),
  };
}

/** Null when Context.dev has no brand for it; undefined when the lookup failed. */
async function lookUpCompany(
  client: ContextClient,
  domain: string,
): Promise<CompanyFacts | null | undefined> {
  const answer = await client.post("/brand/retrieve", {
    type: "by_domain",
    domain,
    timeoutOpts: { milliseconds: LOOKUP_TIMEOUT_MS, behavior: "fail" },
  });
  // 400 NOT_FOUND or WEBSITE_ACCESS_ERROR, 422 a personal domain: no brand.
  if (!answer.ok)
    return [400, 404, 422].includes(answer.status) ? null : undefined;
  const parsed = z
    .object({ brand: brandSchema.nullable().catch(null) })
    .safeParse(answer.body);
  const brand = parsed.success ? parsed.data.brand : null;
  if (!brand) return null;
  const industry = brand.industries?.eic[0];
  return {
    name: brand.title ?? domain,
    domain,
    about: sentences(brand.description ?? brand.slogan ?? null, 280),
    industry:
      [industry?.industry, industry?.subindustry].filter(Boolean).join(", ") ||
      null,
    employees: brand.employees?.range ?? null,
    location:
      [brand.address?.city, brand.address?.country]
        .filter(Boolean)
        .join(", ") || null,
  };
}

async function companyNews(
  client: ContextClient,
  domain: string,
  now: number,
): Promise<ResearchSource[]> {
  const answer = await client.post("/news/search", {
    searchBy: { type: "entity", entity: { type: "domain", domain } },
    filterBy: { date: { from: now - NEWS_DAYS * 24 * 3_600_000, to: now } },
    sortBy: { type: "newest" },
    limit: 5,
  });
  if (!answer.ok) return [];
  const parsed = newsSchema.safeParse(answer.body);
  if (!parsed.success) return [];
  return parsed.data.data
    .filter((item) => item !== null)
    .filter((item) => httpsUrl(item.url))
    .map((item) => ({
      title: [item.title, item.source?.name].filter(Boolean).join(" · "),
      url: item.url,
      text: item.description?.slice(0, 400) ?? "",
      date: isoDay(item.published_at),
    }));
}

async function webResults(
  client: ContextClient,
  query: string,
): Promise<ResearchSource[]> {
  const answer = await client.post("/web/search", { query, numResults: 5 });
  if (!answer.ok) return [];
  const parsed = webSchema.safeParse(answer.body);
  if (!parsed.success) return [];
  return parsed.data.results
    .filter((item) => item !== null)
    .filter((item) => httpsUrl(item.url))
    .map((item) => ({
      title: item.title.slice(0, 200),
      url: item.url,
      text: item.description.slice(0, 400),
      date: null,
    }));
}

/** The whole sentences that fit in `max` characters (the first one cut, if it alone doesn't). */
function sentences(text: string | null, max: number): string | null {
  if (!text) return null;
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  const end = Math.max(
    cut.lastIndexOf(". "),
    cut.lastIndexOf("! "),
    cut.lastIndexOf("? "),
  );
  return end > 40
    ? cut.slice(0, end + 1)
    : `${cut.slice(0, max - 1).trimEnd()}…`;
}

function httpsUrl(url: string): boolean {
  try {
    return new URL(url).protocol === "https:";
  } catch {
    return false;
  }
}

function isoDay(value: string | null | undefined): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10);
}

/**
 * A cached answer when it is fresh, else the lookup's, kept for next time
 * unless it failed (undefined).
 */
async function cached<T>(
  cache: ResearchCache,
  key: string,
  now: number,
  look: () => Promise<T | null | undefined>,
): Promise<T | null> {
  const hit = (await cache.get(key)) as
    | { at: number; value: T | null }
    | undefined;
  if (hit && now - hit.at < RESEARCH_TTL_MS) return hit.value;
  const value = await look();
  if (value === undefined) return null;
  await cache.set(key, { at: now, value });
  return value;
}

/**
 * Look the outside guests up. Personal addresses (gmail.com, …) aren't:
 * with no company to anchor on, a name search finds strangers. Throws
 * `ResearchUnavailable` when Context.dev can't be used at all.
 */
export async function researchGuests(
  client: ContextClient,
  guests: Guest[],
  cache: ResearchCache,
  now = Date.now(),
): Promise<GuestResearch[]> {
  const companies = new Map<string, Promise<CompanyFacts | null>>();
  const news = new Map<string, Promise<ResearchSource[]>>();
  const company = (domain: string) => {
    if (!companies.has(domain)) {
      companies.set(
        domain,
        cached(cache, `company:${domain}`, now, () =>
          lookUpCompany(client, domain),
        ),
      );
      const recent = companyNews(client, domain, now);
      // Awaited below; when another lookup fails first, it never is.
      recent.catch(() => {});
      news.set(domain, recent);
    }
    return companies.get(domain)!;
  };
  return Promise.all(
    guests.map(async (guest): Promise<GuestResearch> => {
      if (guest.personal) {
        return {
          guest,
          match: null,
          company: null,
          news: [],
          web: [],
          skipped: `A personal address (${guest.domain}): no company to anchor a search on, so they weren't looked up.`,
        };
      }
      const [match, facts] = await Promise.all([
        cached(cache, `person:${guest.email}`, now, () =>
          lookUpPerson(client, guest),
        ),
        company(guest.domain),
      ]);
      const who = match?.fullName ?? guest.name;
      const web =
        who && who.includes(" ")
          ? await webResults(
              client,
              `"${who.replaceAll('"', "")}" ${facts?.name ?? guest.domain}`,
            )
          : [];
      return {
        guest,
        match,
        company: facts,
        news: await news.get(guest.domain)!,
        web,
        skipped: null,
      };
    }),
  );
}
