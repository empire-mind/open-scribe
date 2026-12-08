/**
 * Writing one meeting prep: look the outside guests up, read the mail with
 * them, and have the model write it. The calls come in as `PrepTools`, so
 * this runs the same in the Worker (src/server/prep/run.ts) and in tests.
 */
import type {
  Attendee,
  MeetingPrepContent,
  PrepCost,
  PrepSources,
} from "@/api/contract";
import { guestsOf, MAX_RESEARCHED } from "./guests";
import { MailUnavailable, readMail, type MailThread } from "./mail";
import {
  buildPrepMessages,
  hasMaterial,
  PREP_SCHEMA,
  readPrepAnswer,
} from "./prompt";
import {
  ContextClient,
  researchGuests,
  ResearchUnavailable,
  type GuestResearch,
  type ResearchCache,
} from "./research";

export interface PrepTools {
  /** Context.dev through the Gateway, or why it can't be used. */
  context: typeof fetch | { unavailable: string };
  /** Google (Gmail) on the person's connection. */
  google: typeof fetch;
  /** Where the person allows Scribe to read their mail, when it's refused. */
  connectUrl: string | null;
  /** One chat completion: the answer's text and token counts. */
  complete(request: {
    messages: { role: "system" | "user"; content: string }[];
    schema: object;
  }): Promise<{
    content: string | null;
    model: string;
    inputTokens: number;
    outputTokens: number;
  }>;
  cache: ResearchCache;
  now?: number;
}

interface PrepRequest {
  title: string;
  startsAt: string;
  attendees: Attendee[];
  /** The person preparing: their domain marks teammates; their Gmail is read. */
  ownerEmail: string;
}

type PrepOutcome =
  | {
      status: "ready";
      content: MeetingPrepContent;
      sources: PrepSources;
      cost: PrepCost;
    }
  | { status: "unavailable"; sources: PrepSources; cost: PrepCost };

/** The model's answer wasn't the JSON asked for. */
export class PrepWriteError extends Error {}

export async function prepare(
  request: PrepRequest,
  tools: PrepTools,
): Promise<PrepOutcome> {
  const now = tools.now ?? Date.now();
  const guests = guestsOf(request.attendees, request.ownerEmail);
  const outside = guests.filter((guest) => !guest.teammate);
  const looked = outside.slice(0, MAX_RESEARCHED);
  const cost: PrepCost = {
    contextCredits: 0,
    model: null,
    inputTokens: 0,
    outputTokens: 0,
  };

  const researching = (async (): Promise<{
    found: GuestResearch[];
    state: PrepSources["research"];
  }> => {
    if (looked.length === 0) return { found: [], state: { state: "skipped" } };
    if ("unavailable" in tools.context) {
      return {
        found: [],
        state: { state: "not_set_up", setup: tools.context.unavailable },
      };
    }
    const client = new ContextClient(tools.context);
    try {
      const found = await researchGuests(client, looked, tools.cache, now);
      return { found, state: { state: "used" } };
    } catch (error) {
      if (!(error instanceof ResearchUnavailable)) throw error;
      return { found: [], state: { state: "failed", message: error.message } };
    } finally {
      cost.contextCredits = client.credits;
    }
  })();

  const reading = (async (): Promise<{
    threads: MailThread[];
    state: PrepSources["mail"];
  }> => {
    try {
      const threads = await readMail(
        tools.google,
        guests,
        request.title,
        request.ownerEmail,
      );
      return { threads, state: { state: "used" } };
    } catch (error) {
      if (!(error instanceof MailUnavailable)) {
        console.error("[prep] mail", error);
        return {
          threads: [],
          state: { state: "failed", message: "Gmail couldn't be read." },
        };
      }
      return {
        threads: [],
        state: error.notConnected
          ? { state: "not_connected", connectUrl: tools.connectUrl }
          : { state: "failed", message: error.message },
      };
    }
  })();

  const [research, mail] = await Promise.all([researching, reading]);
  const sources: PrepSources = { research: research.state, mail: mail.state };
  const researchOff =
    sources.research.state === "not_set_up" ||
    sources.research.state === "failed";
  if (researchOff && sources.mail.state !== "used") {
    return { status: "unavailable", sources, cost };
  }

  const input = {
    title: request.title,
    startsAt: request.startsAt,
    guests: [...looked, ...guests.filter((guest) => !looked.includes(guest))],
    research: research.found,
    threads: mail.threads,
    today: new Date(now).toISOString().slice(0, 10),
  };
  const { messages, material } = buildPrepMessages(input);
  let raw: string | null = null;
  // Nothing found anywhere: no need to ask the model to say so.
  if (hasMaterial(input)) {
    const answer = await tools.complete({ messages, schema: PREP_SCHEMA });
    raw = answer.content;
    cost.model = answer.model;
    cost.inputTokens = answer.inputTokens;
    cost.outputTokens = answer.outputTokens;
  }
  const content = readPrepAnswer(raw, input, material);
  if (!content) throw new PrepWriteError("The model's answer wasn't a prep.");
  // Guests listed only by name: a large meeting's outside guests past the cap.
  content.notResearched = outside.length - looked.length;
  content.people = content.people.filter(
    (person) =>
      person.teammate || looked.some((guest) => guest.email === person.email),
  );
  return { status: "ready", content, sources, cost };
}
