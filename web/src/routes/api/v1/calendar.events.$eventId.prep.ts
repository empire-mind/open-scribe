import { createFileRoute } from "@tanstack/react-router";
import { api, apiError, json, requireApiUser } from "@/server/api";
import { type PrepAnswer, prepOfEvent } from "@/server/prep/requests";

/** The answer for the Mac app: the prep, or the error the contract names. */
function answer(result: PrepAnswer): Response {
  if ("prep" in result) return json({ prep: result.prep });
  switch (result.error) {
    case "not_connected":
      return json(
        {
          error: "not_connected",
          message: "Google isn't connected.",
          connectUrl: result.connectUrl,
        },
        409,
      );
    case "no_guests":
      return apiError(409, "no_guests", "Nobody else is on this event.");
    case "google_error":
      return apiError(502, "google_error", "Couldn't reach Google Calendar.");
    default:
      return apiError(404, "not_found");
  }
}

// The prep of one of the person's calendar events (src/api/contract.ts,
// "Meeting prep"). GET starts it when it has none; POST writes it again.
export const Route = createFileRoute("/api/v1/calendar/events/$eventId/prep")({
  server: {
    handlers: {
      GET: api(async ({ request, params }) => {
        const user = await requireApiUser(request);
        return answer(await prepOfEvent(request, user, params.eventId!));
      }),
      POST: api(async ({ request, params }) => {
        const user = await requireApiUser(request);
        return answer(
          await prepOfEvent(request, user, params.eventId!, { force: true }),
        );
      }),
    },
  },
});
