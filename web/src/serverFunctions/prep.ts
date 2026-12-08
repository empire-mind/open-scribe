import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { ensureUserMiddleware } from "@every-app/sdk/tanstack-start";
import { z } from "zod";
import { meetingsForEvents } from "@/server/meetings";
import { prepForMeeting } from "@/server/prep/preps";
import { prepOfEvent } from "@/server/prep/requests";

const eventInput = z.object({ eventId: z.string().min(1).max(255) }).strict();

/**
 * A calendar event's prep, started when it has none (the prep page), with
 * the notes taken in that meeting, if any.
 */
export const getEventPrep = createServerFn()
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => eventInput.parse(data))
  .handler(async ({ data, context: { user } }) => {
    const [answer, recorded] = await Promise.all([
      prepOfEvent(getRequest(), user, data.eventId),
      meetingsForEvents(user, [data.eventId]),
    ]);
    return { ...answer, meetingId: recorded[data.eventId] ?? null };
  });

/** Write the prep again (Try again, Prepare again). */
export const redoEventPrep = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => eventInput.parse(data))
  .handler(({ data, context: { user } }) =>
    prepOfEvent(getRequest(), user, data.eventId, { force: true }),
  );

/** The prep of the event a meeting was recorded from; the owner's alone. */
export const getMeetingPrep = createServerFn()
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) =>
    z.object({ id: z.string().uuid() }).strict().parse(data),
  )
  .handler(({ data, context: { user } }) =>
    prepForMeeting(user, data.id, new URL(getRequest().url).origin),
  );
