import { ArrowSquareOutIcon, WarningIcon } from "@phosphor-icons/react";
import { cn } from "cn";
import type { ReactNode } from "react";
import type {
  MeetingPrep,
  MeetingPrepContent,
  PrepFact,
  PrepMailPoint,
  PrepPerson,
  PrepSource,
  PrepSources,
} from "@/api/contract";
import {
  Btn,
  btnClass,
  SectionMessage,
  Spinner,
} from "@/client/components/optic";
import { Note } from "@/client/components/WorkspacePage";
import { shortDate } from "@talk/ui/lib/dates";

const Waiting = () => <Spinner />;

/**
 * A meeting prep: what to read first, who is coming (each line with its
 * sources), and what the person's mail with them says. Every state of a
 * prep has its own words: being prepared, updated, failed, nothing found,
 * Context.dev or the mail missing, nothing to prepare with.
 */
export function PrepView({
  prep,
  onRedo,
}: {
  prep: MeetingPrep;
  /** Write it again (Try again, Prepare again); absent on a past meeting. */
  onRedo?: () => void;
}) {
  const { content, sources } = prep;
  if (prep.status === "unavailable" && sources) {
    return <Unavailable sources={sources} onRedo={onRedo} />;
  }
  if (!content) {
    return prep.status === "failed" ? (
      <SectionMessage
        compact
        tone="bad"
        icon={WarningIcon}
        title={prep.error ?? "The prep couldn't be written."}
        actions={onRedo && <Redo onClick={onRedo}>Try again</Redo>}
      />
    ) : (
      <>
        <SectionMessage
          compact
          icon={Waiting}
          title="Preparing: looking the guests up and reading your mail with them. It takes a minute or two."
        />
        <PrepToCome />
      </>
    );
  }
  return (
    <div className="o-prep">
      {prep.status === "preparing" && (
        <Note icon={<Spinner />}>Preparing it again…</Note>
      )}
      {prep.status === "failed" && (
        <Note
          tone="warn"
          action={onRedo && <Redo onClick={onRedo}>Try again</Redo>}
        >
          {prep.error ?? "It couldn't be prepared again."} This is the earlier
          one.
        </Note>
      )}
      <div
        className={cn(
          "o-prep-body",
          prep.status === "preparing" && "o-prep-stale",
        )}
      >
        <Content content={content} sources={sources} />
      </div>
      <Footer prep={prep} onRedo={onRedo} />
    </div>
  );
}

function Content({
  content,
  sources,
}: {
  content: MeetingPrepContent;
  sources: PrepSources | null;
}) {
  const outside = content.people.filter((person) => !person.teammate);
  const teammates = content.people.filter((person) => person.teammate);
  const empty =
    content.brief.length === 0 &&
    content.mail.length === 0 &&
    outside.every((person) => !person.headline && person.about.length === 0);
  const researched = sources?.research.state === "used";
  return (
    <>
      {empty ? (
        <p className="o-prep-muted">
          {researched
            ? "Nothing found: no public profile matched these guests' addresses"
            : "Nothing found"}
          {sources?.mail.state === "used"
            ? ", and there's no recent mail with them."
            : "."}
        </p>
      ) : (
        content.brief.length > 0 && (
          <PrepSection title="Going in">
            <ul className="o-prep-list">
              {content.brief.map((line, i) => (
                <li key={i}>
                  <span aria-hidden className="o-md-dot" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </PrepSection>
        )
      )}

      {(outside.length > 0 || content.notResearched > 0) && (
        <PrepSection title="Who's coming">
          <ResearchNotice research={sources?.research} />
          <ul className="o-prep-people">
            {outside.map((person) => (
              <Person key={person.email} person={person} />
            ))}
          </ul>
          {content.notResearched > 0 && (
            <p className="o-prep-small">
              {content.notResearched} more outside{" "}
              {content.notResearched === 1 ? "guest wasn't" : "guests weren't"}{" "}
              looked up: a prep covers the first six.
            </p>
          )}
        </PrepSection>
      )}

      <PrepSection title="From your mail">
        <MailNotice mail={sources?.mail} />
        {content.mail.length > 0 ? (
          <ul className="o-prep-mail">
            {content.mail.map((point, i) => (
              <MailPoint key={i} point={point} />
            ))}
          </ul>
        ) : (
          sources?.mail.state === "used" && (
            <p className="o-prep-small">No recent mail with them.</p>
          )
        )}
      </PrepSection>

      {teammates.length > 0 && (
        <p className="o-prep-small">
          Also from your team:{" "}
          {teammates.map((person) => person.name ?? person.email).join(", ")}.
        </p>
      )}
    </>
  );
}

function PrepSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="o-prep-sec">
      <h3>{title}</h3>
      {children}
    </section>
  );
}

function Person({ person }: { person: PrepPerson }) {
  return (
    <li className="o-prep-person">
      <div className="o-prep-who">
        <span className="o-prep-name">
          {person.name ?? person.email}
          {person.headline && <span> · {person.headline}</span>}
        </span>
        <span className="o-prep-contact">
          {person.name && <span>{person.email}</span>}
          {person.profileUrl && (
            <a
              href={person.profileUrl}
              target="_blank"
              rel="noreferrer"
              className="o-ws-link"
            >
              Profile
              <ArrowSquareOutIcon aria-hidden />
            </a>
          )}
        </span>
      </div>
      {person.company?.about && (
        <p className="o-prep-company">
          <span>{person.company.name}</span>
          {": "}
          {person.company.about}
        </p>
      )}
      {person.about.length > 0 && (
        <ul className="o-prep-list">
          {person.about.map((fact, i) => (
            <Fact key={i} fact={fact} />
          ))}
        </ul>
      )}
      {person.recent.length > 0 && (
        <div className="o-prep-recent">
          <h4 className="o-prep-label">Recent</h4>
          <ul className="o-prep-list">
            {person.recent.map((fact, i) => (
              <Fact key={i} fact={fact} date={fact.date} />
            ))}
          </ul>
        </div>
      )}
      {person.nothingFound && (
        <p className="o-prep-small">{person.nothingFound}</p>
      )}
    </li>
  );
}

function Fact({ fact, date }: { fact: PrepFact; date?: string | null }) {
  return (
    <li>
      <span aria-hidden className="o-md-dot" />
      <span>
        {date && (
          <span className="o-prep-date">
            {shortDate(`${date}T12:00:00`)} ·{" "}
          </span>
        )}
        {fact.text}{" "}
        <span className="o-prep-srcs">
          {fact.sources.map((source, i) => (
            <SourceChip key={i} source={source} />
          ))}
        </span>
      </span>
    </li>
  );
}

/** A source as a small link; one with no page (a lookup) is plain text. */
function SourceChip({ source }: { source: PrepSource }) {
  const label = sourceLabel(source);
  return source.url ? (
    <a
      href={source.url}
      target="_blank"
      rel="noreferrer"
      title={source.title}
      className="o-prep-src"
    >
      {label}
    </a>
  ) : (
    <span title={source.title} className="o-prep-src">
      {label}
    </span>
  );
}

/** The site's name ("techcrunch.com"), or the lookup's ("Context.dev"). */
function sourceLabel(source: PrepSource): string {
  if (!source.url) {
    return source.title.startsWith("Context.dev")
      ? "Context.dev"
      : source.title;
  }
  try {
    return new URL(source.url).hostname.replace(/^www\./, "");
  } catch {
    return source.title;
  }
}

const kinds: Record<PrepMailPoint["kind"], string> = {
  said: "Last said",
  open: "Open",
  promised: "Promised",
};

function MailPoint({ point }: { point: PrepMailPoint }) {
  return (
    <li>
      <span className="o-prep-label">
        {kinds[point.kind]}
        {point.date && (
          <span className="o-tnum">
            {" "}
            · {shortDate(`${point.date}T12:00:00`)}
          </span>
        )}
      </span>
      <span>
        {point.text}{" "}
        {point.thread && (
          <a
            href={point.thread.url}
            target="_blank"
            rel="noreferrer"
            title="Open the thread in Gmail"
            className="o-prep-src"
          >
            {point.thread.subject}
          </a>
        )}
      </span>
    </li>
  );
}

function ResearchNotice({
  research,
}: {
  research: PrepSources["research"] | undefined;
}) {
  if (research?.state === "not_set_up") {
    return (
      <Note>
        The guests weren't looked up on the web: Context.dev isn't set up on
        this workspace. An admin adds a Context.dev key to the Every App Gateway
        (<code>everyapp provider add context</code>
        ).
      </Note>
    );
  }
  if (research?.state === "failed") {
    return (
      <Note tone="warn">
        The guests couldn't be looked up on the web. {research.message}
      </Note>
    );
  }
  return null;
}

function MailNotice({ mail }: { mail: PrepSources["mail"] | undefined }) {
  if (mail?.state === "not_connected") {
    return (
      <Note
        action={
          mail.connectUrl && (
            <a href={mail.connectUrl} className={btnClass("secondary", "sm")}>
              Allow
            </a>
          )
        }
      >
        Scribe may not read your mail yet. Allow it to read your Gmail, and the
        next prep says what was last said with these guests.
      </Note>
    );
  }
  if (mail?.state === "failed") {
    return <Note tone="warn">Your mail couldn't be read. {mail.message}</Note>;
  }
  return null;
}

/** Neither the web nor the mail: say why, and what an admin or the person does. */
function Unavailable({
  sources,
  onRedo,
}: {
  sources: PrepSources;
  onRedo?: () => void;
}) {
  return (
    <div className="o-prep o-prep-none">
      <h3>Nothing to prepare with</h3>
      <p className="o-prep-muted">
        A prep looks the guests up on the web and reads your mail with them, and
        neither is possible now.
      </p>
      <ResearchNotice research={sources.research} />
      <MailNotice mail={sources.mail} />
      {onRedo && (
        <div>
          <Redo onClick={onRedo}>Try again</Redo>
        </div>
      )}
    </div>
  );
}

function Footer({ prep, onRedo }: { prep: MeetingPrep; onRedo?: () => void }) {
  const from = [
    prep.sources?.research.state === "used" && "Context.dev",
    prep.sources?.mail.state === "used" && "your Gmail",
  ].filter(Boolean);
  return (
    <div className="o-prep-foot">
      <span>
        {prep.preparedAt ? `Prepared ${ago(prep.preparedAt)}` : "Prepared"}
        {from.length > 0 && ` from ${from.join(" and ")}`}. Only you see it.
      </span>
      {onRedo && prep.status !== "preparing" && (
        <Redo onClick={onRedo}>Prepare again</Redo>
      )}
    </div>
  );
}

/** Every retry in Scribe is this one shape: a small secondary button. */
function Redo({
  onClick,
  children,
}: {
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <Btn variant="secondary" size="sm" onClick={onClick}>
      {children}
    </Btn>
  );
}

/** "just now", "12 minutes ago", "3 hours ago", else the date. */
function ago(iso: string): string {
  const minutes = Math.round((Date.now() - Date.parse(iso)) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? "" : "s"} ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  return `on ${shortDate(iso)}`;
}

/** The shape of a prep on its way: a few lines, then people (Optic's ghosts). */
function PrepToCome() {
  const blocks = [
    [96, ["83%", "58%"]],
    [160, ["92%", "67%"]],
    [128, ["75%", "58%"]],
  ] as const;
  return (
    <div aria-hidden className="o-prep-ghosts">
      {blocks.map(([head, lines], i) => (
        <div key={i}>
          <span className="o-ghost o-prep-ghost-head" style={{ width: head }} />
          {lines.map((width, j) => (
            <span key={j} className="o-ghost" style={{ width }} />
          ))}
        </div>
      ))}
    </div>
  );
}
