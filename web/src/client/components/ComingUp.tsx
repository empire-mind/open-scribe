import { Link, useRouter } from "@tanstack/react-router";
import {
  CalendarBlankIcon,
  CalendarCheckIcon,
  CalendarXIcon,
  CaretLeftIcon,
  CaretRightIcon,
  DotsThreeIcon,
  UsersIcon,
  VideoCameraIcon,
  WarningIcon,
} from "@phosphor-icons/react";
import { cn } from "cn";
import { useState } from "react";
import { Btn, btnClass, SectionMessage } from "@/client/components/optic";
import { Section } from "@/client/components/WorkspacePage";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@talk/ui/components/dropdown-menu";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@talk/ui/components/tooltip";
import { groupByDay, timeOfDay } from "@talk/ui/lib/dates";
import { takeNotesLink } from "@/client/lib/mac-app-link";
import type { ComingUp as ComingUpData } from "@/serverFunctions/home";

type Event = Extract<ComingUpData, { state: "ok" }>["events"][number];

const DAYS_PER_PAGE = 3;
/** "Start now" from this long before a meeting until it ends. */
const SOON_MS = 10 * 60_000;

function isSoon(event: Event, now = Date.now()) {
  return (
    new Date(event.start).getTime() - now <= SOON_MS &&
    now < new Date(event.end).getTime()
  );
}

/** The next few days of the calendar, a page of days at a time. */
export function ComingUp({ data }: { data: ComingUpData }) {
  const [page, setPage] = useState(0);
  const days =
    data.state === "ok" ? groupByDay(data.events, (event) => event.start) : [];
  const pages = Math.ceil(days.length / DAYS_PER_PAGE);
  // One primary button: Start now on the first meeting about to start.
  const startNow =
    data.state === "ok"
      ? data.events.find((event) => !event.meetingId && isSoon(event))?.id
      : undefined;
  return (
    <Section
      title="Coming up"
      flush
      className="o-cu"
      actions={
        pages > 1 ? (
          <div className="o-cu-pager">
            <button
              type="button"
              className={cn(btnClass("quiet", "sm"), "o-icon-btn")}
              aria-label="Earlier days"
              disabled={page === 0}
              onClick={() => setPage(page - 1)}
            >
              <CaretLeftIcon aria-hidden />
            </button>
            <button
              type="button"
              className={cn(btnClass("quiet", "sm"), "o-icon-btn")}
              aria-label="Later days"
              disabled={page >= pages - 1}
              onClick={() => setPage(page + 1)}
            >
              <CaretRightIcon aria-hidden />
            </button>
          </div>
        ) : null
      }
    >
      {data.state === "ok" && days.length > 0 ? (
        <ol className="o-cu-days">
          {days
            .slice(page * DAYS_PER_PAGE, (page + 1) * DAYS_PER_PAGE)
            .map((day) => (
              <li key={day.day} className="o-cu-day">
                <h3 className="o-cu-date">
                  <span className="o-cu-dnum">{day.date.getDate()}</span>
                  <span className="o-cu-dname">
                    {day.date.toLocaleDateString(undefined, { month: "long" })}
                    <span>
                      {day.date.toLocaleDateString(undefined, {
                        weekday: "short",
                      })}
                    </span>
                  </span>
                </h3>
                <ul className="o-cu-events">
                  {day.items.map((event) => (
                    <EventRow
                      key={event.id}
                      event={event}
                      primary={event.id === startNow}
                    />
                  ))}
                </ul>
              </li>
            ))}
        </ol>
      ) : (
        <Message data={data} />
      )}
    </Section>
  );
}

function Message({ data }: { data: ComingUpData }) {
  const router = useRouter();
  const [retrying, setRetrying] = useState(false);
  if (data.state === "unavailable") {
    return (
      <SectionMessage
        compact
        icon={CalendarXIcon}
        title="Google Calendar isn't set up on this workspace."
      >
        An admin adds Google to the Every App Gateway.
      </SectionMessage>
    );
  }
  if (data.state === "disconnected") {
    return (
      <SectionMessage
        compact
        icon={CalendarBlankIcon}
        title={
          data.allowMail
            ? "Scribe now reads your mail with a meeting's guests to prepare you for it. Allow it once, and your meetings are back."
            : "See your upcoming meetings and take notes in one click."
        }
        actions={
          <a href={data.connectUrl} className={btnClass("primary", "sm")}>
            {data.allowMail
              ? "Allow"
              : `${data.reconnect ? "Reconnect" : "Connect"} Google Calendar`}
          </a>
        }
      />
    );
  }
  if (data.state === "error") {
    return (
      <SectionMessage
        compact
        tone="warn"
        icon={WarningIcon}
        title={data.message}
        actions={
          <Btn
            size="sm"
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
        }
      />
    );
  }
  return (
    <SectionMessage
      compact
      icon={CalendarCheckIcon}
      title="No meetings in the next two weeks."
    />
  );
}

/** Where the event's prep is: ready to read, or being written. */
function PrepState({ event }: { event: Event }) {
  if (event.prep?.status !== "ready" && event.prep?.status !== "preparing") {
    return null;
  }
  return (
    <Link
      to="/prep/$eventId"
      params={{ eventId: event.id }}
      className={cn(
        "o-cu-prep",
        event.prep.status === "ready" && "o-cu-prep-ready",
      )}
    >
      {event.prep.status === "ready" ? "Prep ready" : "Preparing…"}
    </Link>
  );
}

/**
 * On a touch screen nothing hovers, so the actions a desktop shows on hover
 * wait behind ⋯ (a meeting with a prep opens it instead: the whole row does).
 */
function TouchMore({ event }: { event: Event }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`${event.title} actions`}
        className={cn(btnClass("quiet", "sm"), "o-icon-btn o-cu-more")}
      >
        <DotsThreeIcon aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-max min-w-44">
        <DropdownMenuItem
          render={
            <a
              href={takeNotesLink({
                id: event.id,
                title: event.title,
                start: event.start,
              })}
            />
          }
        >
          Take notes
        </DropdownMenuItem>
        {event.conferenceUrl ? (
          <DropdownMenuItem
            render={
              <a href={event.conferenceUrl} target="_blank" rel="noreferrer" />
            }
          >
            Join the call
          </DropdownMenuItem>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function EventRow({ event, primary }: { event: Event; primary: boolean }) {
  const now = Date.now();
  const live =
    now >= new Date(event.start).getTime() &&
    now < new Date(event.end).getTime();
  const soon = isSoon(event, now);
  const guests = event.attendees.length;
  // Anyone else on it: the title opens its prep.
  const preppable = event.attendees.some((guest) => !guest.self);
  return (
    <li className="o-cu-ev">
      <span className="o-cu-time">
        {live ? <span className="o-cu-now">Now</span> : null}
        <span>
          {timeOfDay(event.start)} – {timeOfDay(event.end)}
        </span>
      </span>
      <span className="o-cu-name" title={event.title}>
        {preppable ? (
          <Link to="/prep/$eventId" params={{ eventId: event.id }}>
            {event.title}
          </Link>
        ) : (
          event.title
        )}
      </span>
      {guests > 1 ? (
        <span className="o-cu-guests" aria-label={`${guests} guests`}>
          <UsersIcon aria-hidden />
          {guests}
        </span>
      ) : null}
      {preppable ? <PrepState event={event} /> : null}
      <span className="o-cu-acts">
        {event.conferenceUrl ? (
          <Tooltip>
            <TooltipTrigger
              render={
                <a
                  href={event.conferenceUrl}
                  target="_blank"
                  rel="noreferrer"
                  aria-label="Join the call"
                  className={cn(
                    btnClass("quiet", "sm"),
                    "o-icon-btn",
                    !soon && "o-cu-reveal",
                  )}
                />
              }
            >
              <VideoCameraIcon aria-hidden />
            </TooltipTrigger>
            <TooltipContent>Join the call</TooltipContent>
          </Tooltip>
        ) : null}
        {event.meetingId ? (
          <Link
            to="/meetings/$id"
            params={{ id: event.meetingId }}
            className={btnClass("secondary", "sm")}
          >
            Open notes
          </Link>
        ) : (
          <a
            href={takeNotesLink({
              id: event.id,
              title: event.title,
              start: event.start,
              join: soon && Boolean(event.conferenceUrl),
            })}
            className={cn(
              btnClass(primary ? "primary" : "secondary", "sm"),
              !soon && "o-cu-reveal",
            )}
          >
            {soon ? "Start now" : "Take notes"}
          </a>
        )}
        {!soon && !event.meetingId && !preppable ? (
          <TouchMore event={event} />
        ) : null}
      </span>
    </li>
  );
}
