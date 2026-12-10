import { Link, useNavigate } from "@tanstack/react-router";
import { UsersIcon } from "@phosphor-icons/react";
import { cn } from "cn";
import { type ReactNode, useSyncExternalStore } from "react";
import { DataGrid, type GridColumn } from "@/client/components/optic";
import { dayLabel, timeOfDay } from "@talk/ui/lib/dates";
import type { listMeetings } from "@/server/meetings";

export type MeetingRow = Awaited<ReturnType<typeof listMeetings>>[number];

/** A meeting that isn't done says so; a done one says nothing. */
const statusLabel = {
  recording: "Recording",
  processing: "Writing notes",
  failed: "Notes failed",
} as const;

/** "Me", or whose meeting it is. */
export function ownerLabel(meeting: MeetingRow): string {
  if (meeting.mine) return "Me";
  return meeting.ownerEmail ?? "A teammate";
}

const COLUMNS: GridColumn<MeetingRow>[] = [
  {
    id: "title",
    header: "Meeting",
    width: "minmax(160px, 1fr)",
    cell: (meeting) => (
      <span className="o-mt">
        {/* A real link, so the row opens in a new tab too; the row's own
            click and Enter open it otherwise. */}
        <Link
          to="/meetings/$id"
          params={{ id: meeting.id }}
          className="o-mt-link"
          tabIndex={-1}
          title={meeting.title}
          onClick={(event) => event.stopPropagation()}
        >
          {meeting.title}
        </Link>
        {meeting.visibility === "team" ? (
          <UsersIcon
            className="o-mt-team"
            role="img"
            aria-label="Shared with the team"
          />
        ) : null}
        {/* Whose it is, only when it isn't yours; then how far it got. */}
        {!meeting.mine || meeting.status !== "done" ? (
          <span className="o-mt-sub">
            {meeting.mine ? null : (
              <span className="o-mt-by" title={ownerLabel(meeting)}>
                {ownerLabel(meeting)}
              </span>
            )}
            {meeting.status !== "done" ? (
              <span className={cn("o-mt-status", `o-mt-${meeting.status}`)}>
                {statusLabel[meeting.status]}
              </span>
            ) : null}
          </span>
        ) : null}
      </span>
    ),
  },
  {
    id: "when",
    header: "When",
    width: "168px",
    align: "end",
    cell: (meeting) => (
      <span className="o-mt-muted">
        {dayLabel(new Date(meeting.startsAt))}, {timeOfDay(meeting.startsAt)}
      </span>
    ),
  },
];

/** On a phone the title keeps the room: today's time, or the day. */
const PHONE_COLUMNS: GridColumn<MeetingRow>[] = [
  COLUMNS[0]!,
  {
    id: "when",
    header: "When",
    width: "max-content",
    align: "end",
    cell: (meeting) => {
      const day = dayLabel(new Date(meeting.startsAt));
      return (
        <span className="o-mt-muted">
          {day === "Today" ? timeOfDay(meeting.startsAt) : day}
        </span>
      );
    },
  },
];

const PHONE = "(max-width: 640px)";
function usePhone() {
  return useSyncExternalStore(
    (onChange) => {
      const query = window.matchMedia(PHONE);
      query.addEventListener("change", onChange);
      return () => query.removeEventListener("change", onChange);
    },
    () => window.matchMedia(PHONE).matches,
    () => false,
  );
}

/** Meetings, newest first, each opening its notes. */
export function MeetingList({
  label,
  meetings,
  actions,
}: {
  label: string;
  meetings: MeetingRow[];
  /** A row's own actions (a ⋯ menu), shown on hover or focus. */
  actions?: (meeting: MeetingRow) => ReactNode;
}) {
  const navigate = useNavigate();
  const phone = usePhone();
  return (
    <DataGrid
      label={label}
      columns={phone ? PHONE_COLUMNS : COLUMNS}
      rows={meetings}
      getRowId={(meeting) => meeting.id}
      onRowOpen={(meeting) =>
        void navigate({ to: "/meetings/$id", params: { id: meeting.id } })
      }
      rowActions={actions}
      actionsWidth="48px"
    />
  );
}
