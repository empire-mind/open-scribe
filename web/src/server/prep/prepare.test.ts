import { describe, expect, it, vi } from "vitest";
import type { Attendee } from "@/api/contract";
import { guestKey, guestsOf, preparesAhead } from "./guests";
import { mailQueries, messageText, titleQuery } from "./mail";
import { prepare, type PrepTools } from "./prepare";
import { buildPrepMessages, readPrepAnswer } from "./prompt";
import type { ResearchCache } from "./research";

const me: Attendee = { email: "me@scribe.test", name: "Me", self: true };
const dana: Attendee = {
  email: "Dana@Acme.example",
  name: "Dana Lee",
  self: false,
};
const sam: Attendee = { email: "sam@scribe.test", name: "Sam", self: false };
const kim: Attendee = { email: "kim@gmail.com", name: "Kim", self: false };
const room: Attendee = {
  email: "c_123@resource.calendar.google.com",
  name: "Room 4",
  self: false,
};

describe("guests", () => {
  it("are the other people: outside, teammates, personal; rooms and duplicates left out", () => {
    const guests = guestsOf([me, dana, sam, kim, room, dana], "me@scribe.test");
    expect(
      guests.map((guest) => [guest.email, guest.teammate, guest.personal]),
    ).toEqual([
      ["dana@acme.example", false, false],
      ["sam@scribe.test", true, false],
      ["kim@gmail.com", false, true],
    ]);
    expect(guestKey(guests)).toBe(
      "dana@acme.example,kim@gmail.com,sam@scribe.test",
    );
  });

  it("prepare ahead only when someone from outside is coming", () => {
    expect(preparesAhead(guestsOf([me, sam], "me@scribe.test"))).toBe(false);
    expect(preparesAhead(guestsOf([me, sam, dana], "me@scribe.test"))).toBe(
      true,
    );
  });

  it("on a personal address, nobody is a teammate", () => {
    const guests = guestsOf(
      [{ email: "a@gmail.com", name: null, self: true }, kim],
      "a@gmail.com",
    );
    expect(guests[0]?.teammate).toBe(false);
  });
});

describe("mail", () => {
  it("searches the outside guests over a year, and a distinctive title", () => {
    const guests = guestsOf([me, dana, sam], "me@scribe.test");
    expect(mailQueries(guests, "Acme pilot pricing review")).toEqual([
      {
        q: "{from:dana@acme.example to:dana@acme.example cc:dana@acme.example} newer_than:365d",
        max: 6,
      },
      { q: '"Acme pilot pricing review" newer_than:90d', max: 3 },
    ]);
    expect(titleQuery("Sync")).toBeNull();
  });

  it("keeps a message's own words, not the history it quotes", () => {
    const text = [
      "Thanks, the pilot can start on the 15th.",
      "",
      "On Tue, Dec 2, 2026 at 10:00 Dana Lee <dana@acme.example> wrote:",
      "> Can we start the pilot?",
    ].join("\n");
    const data = btoa(text).replaceAll("+", "-").replaceAll("/", "_");
    expect(
      messageText({
        mimeType: "multipart/alternative",
        parts: [{ mimeType: "text/plain", body: { data } }],
      }),
    ).toBe("Thanks, the pilot can start on the 15th.");
  });
});

describe("the prep's answer", () => {
  const input = {
    title: "Acme pilot",
    startsAt: "2026-12-09T17:00:00Z",
    guests: guestsOf([me, dana], "me@scribe.test"),
    research: [
      {
        guest: guestsOf([me, dana], "me@scribe.test")[0]!,
        match: null,
        company: {
          name: "Acme",
          domain: "acme.example",
          about: "Makes anvils.",
          industry: null,
          employees: null,
          location: null,
        },
        news: [],
        web: [
          {
            title: "Dana Lee joins Acme",
            url: "https://news.example/dana",
            text: "Dana Lee is Acme's new head of partnerships.",
            date: null,
          },
        ],
        skipped: null,
      },
    ],
    threads: [
      {
        id: "t1",
        subject: "Pilot",
        url: "https://mail.google.com/mail/?authuser=me#all/t1",
        messages: [
          {
            from: "Dana Lee <dana@acme.example>",
            to: "me@scribe.test",
            date: "2026-12-02",
            text: "Can you send the proposal by Friday?",
          },
        ],
      },
    ],
    today: "2026-12-08",
  };

  it("cites by number, and links only what was in the material", () => {
    const { messages, material } = buildPrepMessages(input);
    expect(messages[1]!.content).toContain("[S1] Their domain's company, Acme");
    expect(messages[1]!.content).toContain("[S2] Web result for their name");
    expect(messages[1]!.content).toContain("T1:");
    const content = readPrepAnswer(
      JSON.stringify({
        brief: ["Dana asked for the proposal by Friday."],
        people: [
          {
            guest: "G1",
            about: [
              { text: "Head of partnerships at Acme.", sources: ["S2"] },
              { text: "A guess with no source.", sources: [] },
              { text: "Cites what doesn't exist.", sources: ["S9"] },
            ],
            recent: [],
            nothingFound: null,
          },
        ],
        mail: [
          {
            kind: "open",
            text: "The proposal.",
            date: "2026-12-02",
            thread: "T1",
          },
          { kind: "said", text: "No such thread.", date: null, thread: "T7" },
        ],
      }),
      input,
      material,
    );
    expect(content?.people[0]).toMatchObject({
      email: "dana@acme.example",
      name: "Dana Lee",
      company: { name: "Acme", about: "Makes anvils." },
      about: [
        {
          text: "Head of partnerships at Acme.",
          sources: [{ url: "https://news.example/dana" }],
        },
      ],
      nothingFound: null,
    });
    expect(content?.mail).toEqual([
      {
        kind: "open",
        text: "The proposal.",
        date: "2026-12-02",
        thread: { subject: "Pilot", url: input.threads[0]!.url },
      },
      { kind: "said", text: "No such thread.", date: null, thread: null },
    ]);
  });

  it("says plainly when nothing reliable was found", () => {
    const { material } = buildPrepMessages(input);
    const content = readPrepAnswer(
      JSON.stringify({ brief: [], people: [], mail: [] }),
      input,
      material,
    );
    expect(content?.people[0]?.nothingFound).toBe(
      "Nothing reliable found on Dana Lee.",
    );
    expect(readPrepAnswer("not json", input, material)).toBeNull();
  });
});

/** A fake Context.dev: each path's answer, and what it was sent. */
function contextApi(answers: Record<string, unknown>) {
  const sent: { path: string; body: Record<string, unknown> }[] = [];
  const fetcher = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    const path = new URL(String(url)).pathname.replace("/v1", "");
    sent.push({ path, body: JSON.parse(String(init?.body)) });
    const answer = answers[path];
    if (answer === undefined) return Response.json({}, { status: 404 });
    return Response.json(answer);
  }) as unknown as typeof fetch;
  return { fetcher, sent };
}

function memoryCache(): ResearchCache {
  const kept = new Map<string, unknown>();
  return {
    get: async (key) => kept.get(key),
    set: async (key, value) => void kept.set(key, value),
  };
}

const noMail = (async () =>
  Response.json({ threads: [] })) as unknown as typeof fetch;

function tools(overrides: Partial<PrepTools> = {}): PrepTools {
  return {
    context: contextApi({}).fetcher,
    google: noMail,
    connectUrl: "https://gateway.example/connect/google-workspace",
    complete: vi.fn(async () => ({
      content: JSON.stringify({ brief: [], people: [], mail: [] }),
      model: "gpt-6-luna",
      inputTokens: 1000,
      outputTokens: 200,
    })),
    cache: memoryCache(),
    now: Date.parse("2026-12-08T12:00:00Z"),
    ...overrides,
  };
}

const request = {
  title: "Acme pilot",
  startsAt: "2026-12-09T17:00:00Z",
  attendees: [me, dana, sam],
  ownerEmail: "me@scribe.test",
};

describe("prepare", () => {
  it("looks the outside guests up with public identifiers only, and counts the credits", async () => {
    const api = contextApi({
      "/people/enrich": {
        match: {
          status: "candidate",
          score: 93,
          person: {
            name: { full: "Dana Lee" },
            current_role: {
              title: "Head of Partnerships",
              organization: { name: "Acme", domain: "acme.example" },
            },
            social_urls: ["https://www.linkedin.com/in/dana-lee-example"],
            experience: [],
          },
        },
        key_metadata: { credits_consumed: 20 },
      },
      "/brand/retrieve": {
        brand: { title: "Acme", description: "Makes anvils." },
        key_metadata: { credits_consumed: 10 },
      },
      "/news/search": { data: [], key_metadata: { credits_consumed: 1 } },
      "/web/search": { results: [], key_metadata: { credits_consumed: 1 } },
    });
    const run = tools({ context: api.fetcher });
    const outcome = await prepare(request, run);
    if (outcome.status !== "ready") throw new Error(outcome.status);
    // The teammate isn't looked up; the guest is, by address, name and domain.
    expect(api.sent.map((call) => call.path).sort()).toEqual([
      "/brand/retrieve",
      "/news/search",
      "/people/enrich",
      "/web/search",
    ]);
    expect(
      api.sent.find((call) => call.path === "/people/enrich")?.body,
    ).toMatchObject({
      email: "dana@acme.example",
      name: { first: "Dana", last: "Lee" },
      company: { domain: "acme.example" },
    });
    expect(api.sent.find((call) => call.path === "/web/search")?.body).toEqual({
      query: '"Dana Lee" Acme',
      numResults: 5,
    });
    expect(outcome.cost).toEqual({
      contextCredits: 32,
      model: "gpt-6-luna",
      inputTokens: 1000,
      outputTokens: 200,
    });
    expect(outcome.sources).toEqual({
      research: { state: "used" },
      mail: { state: "used" },
    });
    expect(
      outcome.content.people.map((person) => [person.email, person.headline]),
    ).toEqual([
      ["dana@acme.example", "Head of Partnerships at Acme"],
      ["sam@scribe.test", null],
    ]);

    // The next prep with Dana reads the lookups it kept: only the searches are paid again.
    api.sent.length = 0;
    await prepare(request, { ...run, context: api.fetcher });
    expect(api.sent.map((call) => call.path).sort()).toEqual([
      "/news/search",
      "/web/search",
    ]);
  });

  it("without Context.dev, prepares from the mail, and says what an admin adds", async () => {
    const outcome = await prepare(
      request,
      tools({ context: { unavailable: "An admin adds a Context.dev key." } }),
    );
    expect(outcome.status).toBe("ready");
    expect(outcome.sources.research).toEqual({
      state: "not_set_up",
      setup: "An admin adds a Context.dev key.",
    });
  });

  it("with neither the web nor the mail, there is nothing to prepare with", async () => {
    const notConnected = (async () =>
      Response.json(
        { code: "integration_not_connected", message: "Not allowed" },
        {
          status: 409,
          headers: { "x-everyapp-error": "integration_not_connected" },
        },
      )) as unknown as typeof fetch;
    const complete = vi.fn();
    const outcome = await prepare(
      request,
      tools({
        context: { unavailable: "No key." },
        google: notConnected,
        complete,
      }),
    );
    expect(outcome).toMatchObject({
      status: "unavailable",
      sources: {
        mail: {
          state: "not_connected",
          connectUrl: "https://gateway.example/connect/google-workspace",
        },
      },
    });
    expect(complete).not.toHaveBeenCalled();
  });

  it("asks the model nothing when nothing was found", async () => {
    const complete = vi.fn();
    const outcome = await prepare(request, tools({ complete }));
    expect(complete).not.toHaveBeenCalled();
    if (outcome.status !== "ready") throw new Error(outcome.status);
    expect(outcome.content.people[0]?.nothingFound).toBe(
      "Nothing reliable found on Dana Lee.",
    );
  });

  it("stops looking up once Context.dev is out of credits", async () => {
    const outOfCredits = (async () =>
      Response.json(
        { error_code: "USAGE_EXCEEDED" },
        { status: 402 },
      )) as unknown as typeof fetch;
    const outcome = await prepare(request, tools({ context: outOfCredits }));
    expect(outcome.sources.research).toEqual({
      state: "failed",
      message: "Context.dev is out of credits.",
    });
  });
});
