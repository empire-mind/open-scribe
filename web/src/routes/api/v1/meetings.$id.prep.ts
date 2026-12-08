import { createFileRoute } from "@tanstack/react-router";
import { api, json, notFound, requireApiUser } from "@/server/api";
import { prepForMeeting } from "@/server/prep/preps";

// The prep of the calendar event a meeting was recorded from: its owner's
// alone (404 for anyone else, and when there is none).
export const Route = createFileRoute("/api/v1/meetings/$id/prep")({
  server: {
    handlers: {
      GET: api(async ({ request, params }) => {
        const user = await requireApiUser(request);
        const prep = await prepForMeeting(
          user,
          params.id!,
          new URL(request.url).origin,
        );
        return prep ? json({ prep }) : notFound();
      }),
    },
  },
});
