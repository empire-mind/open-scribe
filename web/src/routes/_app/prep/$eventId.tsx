import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { UsersIcon, VideoCameraIcon } from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Btn, btnClass, Panel } from "@/client/components/optic";
import { PrepView } from "@/client/components/Prep";
import { StatusCard } from "@/client/components/StatusCard";
import { WorkspacePage } from "@/client/components/WorkspacePage";
import { takeNotesLink } from "@/client/lib/mac-app-link";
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
    <WorkspacePage
      reading
      parent={
        <Link to="/" className="o-crumb-link">
          Meetings
        </Link>
      }
      title={event?.title ?? prep.title}
      description={
        <span className="o-prep-when">
          <span>Meeting prep</span>
          <span>
            {dayLabel(new Date(start))}, {timeOfDay(start)}
            {event && ` – ${timeOfDay(event.end)}`}
          </span>
          {guests ? (
            <span>
              <UsersIcon aria-hidden />
              {guests} {guests === 1 ? "guest" : "guests"}
            </span>
          ) : null}
        </span>
      }
      actions={
        <>
          {event?.conferenceUrl && !ended && (
            <a
              href={event.conferenceUrl}
              target="_blank"
              rel="noreferrer"
              className={btnClass("quiet")}
            >
              <VideoCameraIcon aria-hidden />
              Join
            </a>
          )}
          {meetingId ? (
            <Link
              to="/meetings/$id"
              params={{ id: meetingId }}
              className={btnClass("secondary")}
            >
              Open notes
            </Link>
          ) : (
            event &&
            !ended && (
              <a
                href={takeNotesLink({
                  id: event.id,
                  title: event.title,
                  start: event.start,
                  join: soon && Boolean(event.conferenceUrl),
                })}
                className={btnClass(soon ? "primary" : "secondary")}
              >
                {soon ? "Start now" : "Take notes"}
              </a>
            )
          )}
        </>
      }
    >
      <Panel as="article" className="o-mtg-doc">
        <PrepView prep={prep} onRedo={ended ? undefined : redo} />
      </Panel>
    </WorkspacePage>
  );
}

type Refusal = Exclude<
  Awaited<ReturnType<typeof getEventPrep>>,
  { prep: unknown }
>;

/** No prep to show: the event isn't there, has nobody else, or Google isn't connected. */
function CantPrepare({ answer }: { answer: Refusal }) {
  const router = useRouter();
  const [retrying, setRetrying] = useState(false);
  const home = (variant: "primary" | "quiet") => (
    <Link to="/" className={btnClass(variant)}>
      Go to your notes
    </Link>
  );
  const [title, body, actions] =
    answer.error === "not_connected"
      ? [
          "Connect Google Calendar",
          "A prep is made from your calendar's guests and your mail with them. Connect Google, and open this page again.",
          <>
            {home("quiet")}
            {answer.connectUrl && (
              <a href={answer.connectUrl} className={btnClass("primary")}>
                Connect Google
              </a>
            )}
          </>,
        ]
      : answer.error === "no_guests"
        ? [
            "Nobody else is coming",
            "This event has no other guests, so there's nobody to prepare for.",
            home("primary"),
          ]
        : answer.error === "google_error"
          ? [
              "Couldn't reach Google Calendar",
              "The event couldn't be read. Your notes aren't affected.",
              <>
                {home("quiet")}
                <Btn
                  variant="secondary"
                  pending={retrying}
                  onClick={async () => {
                    setRetrying(true);
                    try {
                      await router.invalidate();
                    } finally {
                      setRetrying(false);
                    }
                  }}
                >
                  Try again
                </Btn>
              </>,
            ]
          : [
              "This meeting isn't on your calendar",
              "It was deleted, or it's on someone else's calendar.",
              home("primary"),
            ];
  return (
    <div className="flex min-h-full items-center justify-center p-4">
      <StatusCard title={title} actions={actions}>
        {body}
      </StatusCard>
    </div>
  );
}
