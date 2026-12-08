import { ExternalLink } from "lucide-react";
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
import { Button } from "@talk/ui/components/button";
import { Spinner } from "@talk/ui/components/spinner";
import { shortDate } from "@talk/ui/lib/dates";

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
      <Notice action={onRedo && <Redo onClick={onRedo}>Try again</Redo>}>
        {prep.error ?? "The prep couldn't be written."}
      </Notice>
    ) : (
      <>
        <Notice icon={<Spinner />}>
          Preparing: looking the guests up and reading your mail with them. It
          takes a minute or two.
        </Notice>
        <PrepToCome />
      </>
    );
  }
  return (
    <div className="flex flex-col gap-10">
      {prep.status === "preparing" && (
        <Notice icon={<Spinner />}>Preparing it again…</Notice>
      )}
      {prep.status === "failed" && (
        <Notice action={onRedo && <Redo onClick={onRedo}>Try again</Redo>}>
          {prep.error ?? "It couldn't be prepared again."} This is the earlier
          one.
        </Notice>
      )}
      <div
        className={`flex flex-col gap-10 ${prep.status === "preparing" ? "opacity-50" : ""}`}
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
        <p className="leading-relaxed text-muted-foreground">
          {researched
            ? "Nothing found: no public profile matched these guests' addresses"
            : "Nothing found"}
          {sources?.mail.state === "used"
            ? ", and there's no recent mail with them."
            : "."}
        </p>
      ) : (
        content.brief.length > 0 && (
          <Section title="Going in">
            <ul className="flex flex-col gap-1.5 text-[15px] leading-relaxed">
              {content.brief.map((line, i) => (
                <li key={i} className="flex gap-2.5">
                  <span className="mt-2.5 size-1 shrink-0 rounded-full bg-foreground/40" />
                  {line}
                </li>
              ))}
            </ul>
          </Section>
        )
      )}

      {(outside.length > 0 || content.notResearched > 0) && (
        <Section title="Who's coming">
          <ResearchNotice research={sources?.research} />
          <ul className="flex flex-col divide-y divide-dashed divide-border">
            {outside.map((person) => (
              <Person key={person.email} person={person} />
            ))}
          </ul>
          {content.notResearched > 0 && (
            <p className="text-sm text-muted-foreground">
              {content.notResearched} more outside{" "}
              {content.notResearched === 1 ? "guest wasn't" : "guests weren't"}{" "}
              looked up: a prep covers the first six.
            </p>
          )}
        </Section>
      )}

      <Section title="From your mail">
        <MailNotice mail={sources?.mail} />
        {content.mail.length > 0 ? (
          <ul className="flex flex-col gap-3 text-[15px] leading-relaxed">
            {content.mail.map((point, i) => (
              <MailPoint key={i} point={point} />
            ))}
          </ul>
        ) : (
          sources?.mail.state === "used" && (
            <p className="text-sm text-muted-foreground">
              No recent mail with them.
            </p>
          )
        )}
      </Section>

      {teammates.length > 0 && (
        <p className="text-sm text-muted-foreground">
          Also from your team:{" "}
          {teammates.map((person) => person.name ?? person.email).join(", ")}.
        </p>
      )}
    </>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-base font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function Person({ person }: { person: PrepPerson }) {
  return (
    <li className="flex flex-col gap-2 py-5 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
        <span className="font-medium">
          {person.name ?? person.email}
          {person.headline && (
            <span className="font-normal text-muted-foreground">
              {" "}
              · {person.headline}
            </span>
          )}
        </span>
        <span className="flex items-center gap-3 text-sm text-muted-foreground">
          {person.name && <span>{person.email}</span>}
          {person.profileUrl && (
            <a
              href={person.profileUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 hover:text-foreground"
            >
              Profile
              <ExternalLink className="size-3" />
            </a>
          )}
        </span>
      </div>
      {person.company?.about && (
        <p className="text-sm text-muted-foreground">
          <span className="text-foreground/80">{person.company.name}</span>
          {": "}
          {person.company.about}
        </p>
      )}
      {person.about.length > 0 && (
        <ul className="flex flex-col gap-1.5 text-[15px] leading-relaxed">
          {person.about.map((fact, i) => (
            <Fact key={i} fact={fact} />
          ))}
        </ul>
      )}
      {person.recent.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Recent
          </h3>
          <ul className="flex flex-col gap-1.5 text-[15px] leading-relaxed">
            {person.recent.map((fact, i) => (
              <Fact key={i} fact={fact} date={fact.date} />
            ))}
          </ul>
        </div>
      )}
      {person.nothingFound && (
        <p className="text-sm text-muted-foreground">{person.nothingFound}</p>
      )}
    </li>
  );
}

function Fact({ fact, date }: { fact: PrepFact; date?: string | null }) {
  return (
    <li className="flex gap-2.5">
      <span className="mt-2.5 size-1 shrink-0 rounded-full bg-foreground/40" />
      <span>
        {date && (
          <span className="tabular-nums text-muted-foreground">
            {shortDate(`${date}T12:00:00`)} ·{" "}
          </span>
        )}
        {fact.text}{" "}
        <span className="inline-flex flex-wrap gap-1 align-middle">
          {fact.sources.map((source, i) => (
            <SourceChip key={i} source={source} />
          ))}
        </span>
      </span>
    </li>
  );
}

const chip =
  "inline-flex max-w-48 items-center truncate rounded-full border border-border px-2 text-xs leading-5 text-muted-foreground";

/** A source as a small link; one with no page (a lookup) is plain text. */
function SourceChip({ source }: { source: PrepSource }) {
  const label = sourceLabel(source);
  return source.url ? (
    <a
      href={source.url}
      target="_blank"
      rel="noreferrer"
      title={source.title}
      className={`${chip} hover:bg-accent hover:text-foreground`}
    >
      {label}
    </a>
  ) : (
    <span title={source.title} className={chip}>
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
    <li className="flex flex-col gap-0.5">
      <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {kinds[point.kind]}
        {point.date && (
          <span className="tabular-nums">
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
            className={`${chip} align-middle hover:bg-accent hover:text-foreground`}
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
      <Notice>
        The guests weren't looked up on the web: Context.dev isn't set up on
        this workspace. An admin adds a Context.dev key to the Every App Gateway
        (<code className="text-xs">everyapp provider add context</code>
        ).
      </Notice>
    );
  }
  if (research?.state === "failed") {
    return (
      <Notice>
        The guests couldn't be looked up on the web. {research.message}
      </Notice>
    );
  }
  return null;
}

function MailNotice({ mail }: { mail: PrepSources["mail"] | undefined }) {
  if (mail?.state === "not_connected") {
    return (
      <Notice
        action={
          mail.connectUrl && (
            <Button
              size="sm"
              variant="outline"
              nativeButton={false}
              render={<a href={mail.connectUrl} />}
            >
              Allow
            </Button>
          )
        }
      >
        Scribe may not read your mail yet. Allow it to read your Gmail, and the
        next prep says what was last said with these guests.
      </Notice>
    );
  }
  if (mail?.state === "failed") {
    return <Notice>Your mail couldn't be read. {mail.message}</Notice>;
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
    <div className="flex flex-col gap-3">
      <h2 className="text-base font-semibold">Nothing to prepare with</h2>
      <p className="max-w-xl leading-relaxed text-muted-foreground">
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
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4 text-xs text-muted-foreground">
      <span>
        {prep.preparedAt ? `Prepared ${ago(prep.preparedAt)}` : "Prepared"}
        {from.length > 0 && ` from ${from.join(" and ")}`}. Only you see it.
      </span>
      {onRedo && prep.status !== "preparing" && (
        <Redo onClick={onRedo} ghost>
          Prepare again
        </Redo>
      )}
    </div>
  );
}

function Redo({
  onClick,
  ghost = false,
  children,
}: {
  onClick: () => void;
  ghost?: boolean;
  children: ReactNode;
}) {
  return (
    <Button variant={ghost ? "ghost" : "outline"} size="sm" onClick={onClick}>
      {children}
    </Button>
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

/** A state the prep is in, where the prep would be. */
function Notice({
  icon,
  action,
  children,
}: {
  icon?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-lg border border-border bg-card px-4 py-3 text-sm text-muted-foreground">
      <span className="flex items-center gap-2">
        {icon}
        <span>{children}</span>
      </span>
      {action}
    </div>
  );
}

/** The shape of a prep on its way: a few lines, then people. */
function PrepToCome() {
  const people = [
    ["w-40", ["w-11/12", "w-8/12"]],
    ["w-32", ["w-9/12", "w-7/12"]],
  ] as const;
  return (
    <div aria-hidden className="mt-8 flex animate-pulse flex-col gap-8">
      <div className="flex flex-col gap-3">
        <span className="h-3.5 w-24 rounded-full bg-foreground/15" />
        <span className="h-2.5 w-10/12 rounded-full bg-foreground/10" />
        <span className="h-2.5 w-7/12 rounded-full bg-foreground/10" />
      </div>
      {people.map(([name, lines], i) => (
        <div key={i} className="flex flex-col gap-3">
          <span className={`h-3.5 rounded-full bg-foreground/15 ${name}`} />
          {lines.map((line, j) => (
            <span
              key={j}
              className={`h-2.5 rounded-full bg-foreground/10 ${line}`}
            />
          ))}
        </div>
      ))}
    </div>
  );
}
