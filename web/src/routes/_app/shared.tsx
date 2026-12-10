import { createFileRoute } from "@tanstack/react-router";
import { UsersIcon } from "@phosphor-icons/react";
import { MeetingList } from "@/client/components/MeetingList";
import { SectionMessage } from "@/client/components/optic";
import { Section, WorkspacePage } from "@/client/components/WorkspacePage";
import { listMeetings } from "@/serverFunctions/meetings";

export const Route = createFileRoute("/_app/shared")({
  loader: () => listMeetings({ data: { shared: true } }),
  head: () => ({ meta: [{ title: "Shared with me · Scribe" }] }),
  component: Shared,
});

function Shared() {
  const meetings = Route.useLoaderData();
  return (
    <WorkspacePage
      title="Shared with me"
      description="Notes your teammates shared with the team."
    >
      <Section
        title="Notes"
        count={meetings.length || undefined}
        flush
        className="o-notes"
      >
        {meetings.length === 0 ? (
          <SectionMessage compact icon={UsersIcon} title="Nothing shared yet">
            When a teammate shares a meeting or files it in a team folder, it
            shows up here.
          </SectionMessage>
        ) : (
          <MeetingList label="Shared with me" meetings={meetings} />
        )}
      </Section>
    </WorkspacePage>
  );
}
