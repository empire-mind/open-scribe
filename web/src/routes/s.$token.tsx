import { createFileRoute, notFound } from "@tanstack/react-router";
import { NotePencilIcon } from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import { AuthPageCard, AuthPageShell } from "@/client/components/AuthPage";
import { Markdown } from "@/client/components/Markdown";
import {
  PageFrame,
  PageHead,
  Panel,
  SectionMessage,
} from "@/client/components/optic";
import { Transcript } from "@/client/components/Transcript";
import { Wordmark } from "@/client/components/Wordmark";
import { Section } from "@/client/components/WorkspacePage";
import { getSharedMeeting } from "@/serverFunctions/meetings";

// A public route (everyapp.config.ts): anyone with the link reads it. The
// token is the whole check. The page never shows an email address; the
// transcript's speakers carry the names the calendar has (the recorder's and
// the guests'), as the notes already do.
export const Route = createFileRoute("/s/$token")({
  loader: async ({ params }) => {
    const shared = await getSharedMeeting({ data: { token: params.token } });
    if (!shared) throw notFound();
    return { shared };
  },
  head: ({ loaderData }) => ({
    meta: [
      { title: loaderData ? loaderData.shared.title : "Shared meeting" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: Shared,
  notFoundComponent: LinkGone,
});

/**
 * The page is rendered on the server, which doesn't know the reader's time
 * zone: it shows UTC until the browser puts it in local time.
 */
function When({ iso }: { iso: string }) {
  const format = (timeZone?: "UTC") =>
    new Date(iso).toLocaleString("en-US", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone,
    }) + (timeZone ? " UTC" : "");
  const [text, setText] = useState(() => format("UTC"));
  useEffect(() => setText(format()), [iso]);
  return <time dateTime={iso}>{text}</time>;
}

function Shared() {
  const { shared } = Route.useLoaderData();
  return (
    <div className="o-area-workspace o-public h-[100dvh]">
      <PageFrame
        head={
          <>
            <div className="o-public-bar">
              <div className="o-brand o-brand-sm">
                <Wordmark />
              </div>
              <span>Shared meeting notes</span>
            </div>
            <div className="o-ws-top">
              <PageHead
                title={shared.title}
                description={<When iso={shared.startsAt} />}
              />
            </div>
          </>
        }
      >
        <Panel as="article" className="o-mtg-doc">
          {shared.notes ? (
            <Markdown text={shared.notes.markdown} />
          ) : (
            <SectionMessage
              compact
              icon={NotePencilIcon}
              title="No notes yet."
            />
          )}
        </Panel>
        <Section title="Transcript" className="o-public-tr">
          <Transcript segments={shared.segments} speakers={shared.speakers} />
        </Section>
      </PageFrame>
    </div>
  );
}

/** A link that was turned off, or a meeting that was deleted. */
function LinkGone() {
  return (
    <AuthPageShell>
      <AuthPageCard
        title="This link doesn't work"
        helperText="Whoever shared it may have turned it off, or deleted the meeting."
      />
    </AuthPageShell>
  );
}
