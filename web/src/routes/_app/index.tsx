import { createFileRoute } from "@tanstack/react-router";
import { NotePencilIcon } from "@phosphor-icons/react";
import { ComingUp } from "@/client/components/ComingUp";
import { MeetingList } from "@/client/components/MeetingList";
import { SectionMessage } from "@/client/components/optic";
import { Section, WorkspacePage } from "@/client/components/WorkspacePage";
import { getComingUp } from "@/serverFunctions/home";
import { listMeetings } from "@/serverFunctions/meetings";

export const Route = createFileRoute("/_app/")({
  loader: async () => {
    const [comingUp, meetings] = await Promise.all([
      getComingUp(),
      listMeetings({ data: {} }),
    ]);
    return { comingUp, meetings };
  },
  head: () => ({ meta: [{ title: "Scribe" }] }),
  component: Meetings,
});

function Meetings() {
  const { comingUp, meetings } = Route.useLoaderData();
  return (
    <WorkspacePage title="Meetings">
      <ComingUp data={comingUp} />
      <Section
        title="Notes"
        count={meetings.length || undefined}
        flush
        className="o-notes"
      >
        {meetings.length === 0 ? (
          <SectionMessage compact icon={NotePencilIcon} title="No notes yet">
            Take notes from the Mac app, or press Start now on a meeting above.
            They show up here when the meeting ends.
          </SectionMessage>
        ) : (
          <MeetingList label="Notes" meetings={meetings} />
        )}
      </Section>
    </WorkspacePage>
  );
}
