import { fileURLToPath } from "node:url";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { CalendarEvent } from "@/api/contract";
import * as schema from "@/db/schema";

// An in-memory SQLite with the app's migrations stands in for D1.
const testDb = vi.hoisted(() => ({ current: null as unknown }));
vi.mock("@/db", () => ({
  get db() {
    return testDb.current;
  },
}));

const p = await import("./preps");
const { createMeeting, updateMeeting } = await import("../meetings");

beforeAll(async () => {
  const db = drizzle(createClient({ url: ":memory:" }), { schema });
  await migrate(db, {
    migrationsFolder: fileURLToPath(
      new URL("../../../drizzle", import.meta.url),
    ),
  });
  testDb.current = db;
});

const alice = { id: "alice", orgId: "acme", email: "alice@scribe.test" };
const bob = { id: "bob", orgId: "acme", email: "bob@scribe.test" };
const origin = "https://scribe.example";

function event(id: string, startsIn: number, guests: string[]): CalendarEvent {
  const start = new Date(Date.now() + startsIn);
  return {
    id,
    title: `Meeting ${id}`,
    start: start.toISOString(),
    end: new Date(start.getTime() + 30 * 60_000).toISOString(),
    attendees: [
      { email: alice.email, name: "Alice", self: true },
      ...guests.map((email) => ({ email, name: null, self: false })),
    ],
    conferenceUrl: null,
    location: null,
  };
}

describe("meeting preps", () => {
  it("start once, and again only when the guest list changes or the person asks", async () => {
    const startRun = vi.fn(async () => {});
    const acme = event("e1", 3_600_000, ["dana@acme.example"]);
    const first = await p.ensurePrep(alice, acme, { origin, startRun });
    expect(first).toMatchObject({
      status: "preparing",
      eventId: "e1",
      url: "https://scribe.example/prep/e1",
    });
    await p.ensurePrep(alice, acme, { origin, startRun });
    expect(startRun).toHaveBeenCalledTimes(1);

    // Asking again while it's being written starts nothing.
    await p.ensurePrep(alice, acme, { origin, startRun, force: true });
    expect(startRun).toHaveBeenCalledTimes(1);

    const [prepId, run] = startRun.mock.calls[0] as unknown as [string, string];
    await p.finishRun(prepId, run, {
      status: "ready",
      content: { brief: ["Hi"], people: [], mail: [], notResearched: 0 },
      sources: { research: { state: "used" }, mail: { state: "used" } },
      cost: { contextCredits: 32, model: "m", inputTokens: 1, outputTokens: 1 },
    });
    expect(await p.getPrep(alice, "e1", origin)).toMatchObject({
      status: "ready",
      content: { brief: ["Hi"] },
    });

    const more = event("e1", 3_600_000, [
      "dana@acme.example",
      "lee@acme.example",
    ]);
    const again = await p.ensurePrep(alice, more, { origin, startRun });
    expect(startRun).toHaveBeenCalledTimes(2);
    // The last prep stays readable while the new one is written.
    expect(again).toMatchObject({
      status: "preparing",
      content: { brief: ["Hi"] },
    });

    // The old run finishing late doesn't overwrite the new one.
    await p.finishRun(prepId, run, { status: "failed", error: "late" });
    expect((await p.getPrep(alice, "e1", origin))?.status).toBe("preparing");
  });

  it("are their owner's alone, even on a meeting shared with the team", async () => {
    const startRun = vi.fn(async () => {});
    await p.ensurePrep(alice, event("e2", 3_600_000, ["dana@acme.example"]), {
      origin,
      startRun,
    });
    expect(await p.getPrep(bob, "e2", origin)).toBeNull();
    expect(await p.prepSummaries(bob, ["e2"])).toEqual({});

    const meeting = await createMeeting(alice, {
      title: "Acme",
      calendarEventId: "e2",
    });
    await updateMeeting(alice, meeting.id, { visibility: "team" });
    expect(await p.prepForMeeting(alice, meeting.id, origin)).toMatchObject({
      eventId: "e2",
    });
    expect(await p.prepForMeeting(bob, meeting.id, origin)).toBeNull();
  });

  it("refuse an event with nobody else on it", async () => {
    await expect(
      p.ensurePrep(alice, event("e3", 3_600_000, []), {
        origin,
        startRun: async () => {},
      }),
    ).rejects.toBeInstanceOf(p.NoGuests);
  });

  it("start ahead only for the next hours' meetings with someone from outside", async () => {
    const startRun = vi.fn(async () => {});
    await p.prepareAhead(
      alice,
      [
        event("soon-outside", 2 * 3_600_000, ["kai@globex.example"]),
        event("soon-team", 2 * 3_600_000, ["sam@scribe.test"]),
        event("later-outside", 30 * 3_600_000, ["kai@globex.example"]),
      ],
      { origin, startRun },
    );
    expect(
      await p.prepSummaries(alice, [
        "soon-outside",
        "soon-team",
        "later-outside",
      ]),
    ).toEqual({ "soon-outside": { status: "preparing", preparedAt: null } });
    expect(startRun).toHaveBeenCalledTimes(1);
  });
});
