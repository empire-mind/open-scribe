import { UsersIcon } from "@phosphor-icons/react";
import type { Segment, SpeakerLabels } from "@/api/contract";

function clock(ms: number): string {
  const s = Math.floor(ms / 1000);
  const m = Math.floor(s / 60);
  return `${String(m).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

/**
 * The transcript, each line under the name the server worked out for its
 * side (`speakers`: the calendar's names where it has them, else "Me" and
 * "Them"). The names are calendar text, shown as text.
 */
export function Transcript({
  segments,
  speakers,
}: {
  segments: Segment[];
  speakers: SpeakerLabels;
}) {
  if (segments.length === 0) {
    return <p className="o-tr-empty">Nothing transcribed yet.</p>;
  }
  return (
    <div className="o-tr">
      {speakers.guests && (
        <p className="o-tr-guests">
          <UsersIcon aria-hidden />
          <span>{speakers.guests}</span>
        </p>
      )}
      <ol>
        {segments.map((segment) => (
          <li key={segment.seq}>
            <span className="o-tr-time">{clock(segment.startedMs)}</span>
            <span className="o-tr-text">
              {segment.speaker && (
                <span className="o-tr-who">
                  {segment.speaker === "me" ? speakers.me : speakers.them}
                </span>
              )}
              {segment.text}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
