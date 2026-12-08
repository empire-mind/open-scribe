import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { Users, Video } from "lucide-react";
import { useEffect } from "react";
import { toast } from "sonner";
import { Page } from "@/client/components/Page";
import { PrepView } from "@/client/components/Prep";
import { takeNotesLink } from "@/client/lib/mac-app-link";
import { Button } from "@talk/ui/components/button";
import { dayLabel, timeOfDay } from "@talk/ui/lib/dates";
import { getEventPrep, redoEventPrep } from "@/serverFunctions/prep";

/** "Start now" from this long before a meeting until it ends (as Coming up). */
const SOON_MS = 10 * 60_000;

// A calendar event's prep: opening it prepares it when it has none.
export const Route = createFileRoute("/_app/prep/$eventId")({
  loader: ({ params }) => getEventPrep({ data: { eventId: params.eventId } }),
  head: ({ loaderData }) => ({
    meta: [
      {
        title:
          loaderData && "prep" in loaderData
            ? `Prep: ${loaderData.prep.title} · Scribe`
            : "Prep · Scribe",
      },
    ],
  }),
  component: PrepPage,
});

function PrepPage() {
  const data = Route.useLoaderData();
  const { eventId } = Route.useParams();
  const router = useRouter();
  const preparing = "prep" in data && data.prep.status === "preparing";

  // While it's being written, look again every few seconds.
  useEffect(() => {
    if (!preparing) return;
    const timer = setInterval(() => router.invalidate(), 4000);
    return () => clearInterval(timer);
  }, [preparing, router]);

  if (!("prep" in data)) return <CantPrepare answer={data} />;
  const { prep, event, meetingId } = data;

  const redo = async () => {
    try {
      await redoEventPrep({ data: { eventId } });
      await router.invalidate();
    } catch {
      toast.error("Couldn't start the prep again.");
    }
  };

  const start = event?.start ?? prep.startsAt;
  const now = Date.now();
  const ended = event ? Date.parse(event.end) < now : Date.parse(start) < now;
  const soon = event
    ? Date.parse(event.start) - now <= SOON_MS && !ended
    : false;
  const guests = event?.attendees.filter((guest) => !guest.self).length;

  return (
    <Page>
      <header className="flex flex-col gap-2">
        <span className="text-sm text-muted-foreground">Meeting prep</span>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
          {event?.title ?? prep.title}
        </h1>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
          <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
            <span>
              {dayLabel(new Date(start))}, {timeOfDay(start)}
              {event && ` – ${timeOfDay(event.end)}`}
            </span>
            {guests ? (
              <span className="inline-flex items-center gap-1">
                · <Users className="size-3.5" />
                {guests} {guests === 1 ? "guest" : "guests"}
              </span>
            ) : null}
          </p>
          <div className="flex items-center gap-2">
            {event?.conferenceUrl && !ended && (
              <Button
                variant="ghost"
                size="sm"
                nativeButton={false}
                render={
                  <a
                    href={event.conferenceUrl}
                    target="_blank"
                    rel="noreferrer"
                  />
                }
              >
                <Video />
                Join
              </Button>
            )}
            {meetingId ? (
              <Button
                variant="outline"
                size="sm"
                nativeButton={false}
                render={<Link to="/meetings/$id" params={{ id: meetingId }} />}
              >
                Open notes
              </Button>
            ) : (
              event &&
              !ended && (
                <Button
                  variant={soon ? "default" : "outline"}
                  size="sm"
                  nativeButton={false}
                  render={
                    <a
                      href={takeNotesLink({
                        id: event.id,
                        title: event.title,
                        start: event.start,
                        join: soon && Boolean(event.conferenceUrl),
                      })}
                    />
                  }
                >
                  {soon ? "Start now" : "Take notes"}
                </Button>
              )
            )}
          </div>
        </div>
      </header>
      <PrepView prep={prep} onRedo={ended ? undefined : redo} />
    </Page>
  );
}

type Refusal = Exclude<
  Awaited<ReturnType<typeof getEventPrep>>,
  { prep: unknown }
>;

/** No prep to show: the event isn't there, has nobody else, or Google isn't connected. */
function CantPrepare({ answer }: { answer: Refusal }) {
  const router = useRouter();
  const [title, body, action] =
    answer.error === "not_connected"
      ? [
          "Connect Google Calendar",
          "A prep is made from your calendar's guests and your mail with them. Connect Google, and open this page again.",
          answer.connectUrl && (
            <Button
              size="sm"
              nativeButton={false}
              render={<a href={answer.connectUrl} />}
            >
              Connect Google
            </Button>
          ),
        ]
      : answer.error === "no_guests"
        ? [
            "Nobody else is coming",
            "This event has no other guests, so there's nobody to prepare for.",
            null,
          ]
        : answer.error === "google_error"
          ? [
              "Couldn't reach Google Calendar",
              "The event couldn't be read. Your notes aren't affected.",
              <Button
                variant="outline"
                size="sm"
                onClick={() => router.invalidate()}
              >
                Try again
              </Button>,
            ]
          : [
              "This meeting isn't on your calendar",
              "It was deleted, or it's on someone else's calendar.",
              null,
            ];
  return (
    <Page>
      <div className="flex flex-col gap-3">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
          {title}
        </h1>
        <p className="max-w-xl leading-relaxed text-muted-foreground">{body}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {action}
          <Button
            variant="ghost"
            size="sm"
            nativeButton={false}
            render={<Link to="/" />}
          >
            Go to your notes
          </Button>
        </div>
      </div>
    </Page>
  );
}
