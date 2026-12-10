import { CheckIcon, MagnifyingGlassIcon } from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import type { MeetingRow } from "@/client/components/MeetingList";
import { ownerLabel } from "@/client/components/MeetingList";
import { Btn, GlassDialog } from "@/client/components/optic";
import { dayLabel } from "@talk/ui/lib/dates";
import type { Folder } from "@/api/contract";
import { addToFolder } from "@/serverFunctions/folders";
import { listMeetings } from "@/serverFunctions/meetings";

/** Pick meetings to file in a folder. Render it only while open. */
export function AddNotesDialog({
  onClose,
  folder,
  inFolder,
  onAdded,
}: {
  onClose: () => void;
  folder: Folder;
  inFolder: Set<string>;
  onAdded: () => void;
}) {
  const [meetings, setMeetings] = useState<MeetingRow[] | null>(null);
  const [query, setQuery] = useState("");
  const [added, setAdded] = useState<Set<string>>(new Set());
  const [adding, setAdding] = useState<string | null>(null);

  useEffect(() => {
    listMeetings({ data: {} }).then(setMeetings, () =>
      toast.error("Couldn't load your notes."),
    );
  }, []);

  async function add(meeting: MeetingRow) {
    setAdding(meeting.id);
    try {
      const result = await addToFolder({
        data: { folderId: folder.id, meetingId: meeting.id },
      });
      setAdded((current) => new Set(current).add(meeting.id));
      if (result.shared)
        toast(`“${meeting.title}” is now shared with the team.`);
      onAdded();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't add it.");
    } finally {
      setAdding(null);
    }
  }

  const needle = query.trim().toLowerCase();
  const shown = (meetings ?? []).filter(
    (meeting) => !needle || meeting.title.toLowerCase().includes(needle),
  );

  return (
    <GlassDialog
      title={`Add notes to ${folder.name}`}
      description={
        folder.space === "team"
          ? "Notes you add here are shared with the whole team."
          : undefined
      }
      closeButton
      onClose={onClose}
    >
      <div className="o-dialog-main">
        <label className="o-field">
          <MagnifyingGlassIcon aria-hidden />
          <input
            autoFocus
            type="search"
            aria-label="Search notes"
            placeholder="Search notes"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        <div className="o-addlist">
          {meetings === null ? (
            <ul aria-busy="true" aria-label="Loading your notes">
              {[62, 48, 70, 55].map((width) => (
                <li key={width} className="o-addlist-row">
                  <span className="o-addlist-text">
                    <span className="o-ghost" style={{ width: `${width}%` }} />
                  </span>
                </li>
              ))}
            </ul>
          ) : shown.length === 0 ? (
            <p className="o-addlist-empty">No notes found.</p>
          ) : (
            <ul>
              {shown.map((meeting) => {
                const done = inFolder.has(meeting.id) || added.has(meeting.id);
                return (
                  <li key={meeting.id} className="o-addlist-row">
                    <span className="o-addlist-text">
                      <span className="o-addlist-name" title={meeting.title}>
                        {meeting.title}
                      </span>
                      <span className="o-addlist-meta">
                        {dayLabel(new Date(meeting.startsAt))} ·{" "}
                        {ownerLabel(meeting)}
                      </span>
                    </span>
                    {done ? (
                      <span className="o-addlist-done">
                        <CheckIcon aria-hidden />
                        Added
                      </span>
                    ) : (
                      <Btn
                        size="sm"
                        variant="quiet"
                        pending={adding === meeting.id}
                        aria-label={`Add ${meeting.title}`}
                        onClick={() => void add(meeting)}
                      >
                        Add
                      </Btn>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </GlassDialog>
  );
}
