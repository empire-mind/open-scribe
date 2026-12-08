import { createFileRoute } from "@tanstack/react-router";
import { waitUntil } from "cloudflare:workers";
import { api, json, requireApiUser } from "@/server/api";
import {
  CalendarError,
  calendarProblem,
  calendarStatus,
  macCalendarReturn,
  upcomingEvents,
} from "@/server/calendar";
import { prepareAhead, prepSummaries } from "@/server/prep/preps";
import { startRun } from "@/server/prep/run";

export const Route = createFileRoute("/api/v1/calendar/upcoming")({
  server: {
    handlers: {
      GET: api(async ({ request }) => {
        const user = await requireApiUser(request);
        const url = new URL(request.url);
        const hours = Math.min(
          Math.max(Number(url.searchParams.get("hours") ?? 24) || 24, 1),
          24 * 7,
        );
        const status = await calendarStatus(
          request,
          macCalendarReturn(request),
          user,
        );
        if (!status.available || !status.connected) {
          // 409: not connected. `connectUrl` is where to send the person;
          // with nothing to connect, `calendar.reason` says why.
          return json(
            {
              events: [],
              connected: false,
              connectUrl: status.available ? status.connectUrl : null,
              calendar: status,
            },
            409,
          );
        }
        try {
          const events = await upcomingEvents(request, hours);
          const preps = await prepSummaries(
            user,
            events.map((event) => event.id),
          );
          // The Mac app reads this every few minutes: start the preps of the
          // next hours' meetings with outside guests, after answering.
          waitUntil(
            prepareAhead(user, events, {
              origin: new URL(request.url).origin,
              startRun,
            }).catch((error) => console.error("[prep] ahead", error)),
          );
          return json({
            events: events.map((event) => ({
              ...event,
              prep: preps[event.id] ?? null,
            })),
            connected: true,
            calendar: status,
          });
        } catch (error) {
          if (error instanceof CalendarError) {
            return json(
              {
                error: error.code,
                // Why, and what changes it (reconnect, an admin, try again).
                problem: calendarProblem(error, macCalendarReturn(request)),
                events: [],
                connected: true,
                calendar: status,
              },
              502,
            );
          }
          throw error;
        }
      }),
    },
  },
});
