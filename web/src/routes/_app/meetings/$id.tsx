import {
  createFileRoute,
  Link,
  notFound,
  useLoaderData,
  useNavigate,
  useRouter,
} from "@tanstack/react-router";
import {
  CalendarBlankIcon,
  DotsThreeIcon,
  FolderIcon,
  LayoutIcon,
  LinkIcon,
  LockIcon,
  NotePencilIcon,
  UsersIcon,
  WarningIcon,
  WaveformIcon,
} from "@phosphor-icons/react";
import { cn } from "cn";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Markdown } from "@/client/components/Markdown";
import { ownerLabel } from "@/client/components/MeetingList";
import { PrepView } from "@/client/components/Prep";
import {
  Btn,
  btnClass,
  ConfirmAction,
  CopyButton,
  Panel,
  SectionMessage,
  Seg,
  Spinner,
  Switch,
} from "@/client/components/optic";
import { StatusCard } from "@/client/components/StatusCard";
import { Transcript } from "@/client/components/Transcript";
import { Note, WorkspacePage } from "@/client/components/WorkspacePage";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@talk/ui/components/dropdown-menu";
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@talk/ui/components/popover";
import { shortDate, timeOfDay } from "@talk/ui/lib/dates";
import { addToFolder, removeFromFolder } from "@/serverFunctions/folders";
import {
  createShareLink,
  deleteMeeting,
  getMeeting,
  revokeShareLink,
  setMeetingTemplate,
  updateMeeting,
} from "@/serverFunctions/meetings";
import { getMeetingPrep } from "@/serverFunctions/prep";
import { listTemplates } from "@/serverFunctions/templates";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// The address a teammate is sent (the share menu's team link). Whether the
// signed-in reader may open it is getMeeting's answer (src/server/access.ts,
// meetingVisibleTo): the owner, or anyone in the organization once it is
// shared with the team. Everyone else gets CantOpen.
export const Route = createFileRoute("/_app/meetings/$id")({
  loader: async ({ params }) => {
    // A mangled link is the same "can't open" page, not a validation error.
    if (!uuid.test(params.id)) throw notFound();
    const [meeting, templates, prep] = await Promise.all([
      getMeeting({ data: { id: params.id } }),
      listTemplates(),
      // The prep made before the meeting: its owner's alone (null for anyone else).
      getMeetingPrep({ data: { id: params.id } }),
    ]);
    if (!meeting) throw notFound();
    return { meeting, templates: templates.templates, prep };
  },
  head: ({ loaderData }) => ({
    meta: [{ title: `${loaderData?.meeting.title ?? "Meeting"} · Scribe` }],
  }),
  component: MeetingPage,
  notFoundComponent: CantOpen,
});

/**
 * What a link shows someone who may not read the meeting. It is the same
 * whether the meeting is private, deleted or never existed, so the page
 * doesn't tell a stranger which. OpenSEO's in-app not-found shape.
 */
function CantOpen() {
  return (
    <div className="flex min-h-full items-center justify-center p-4">
      <StatusCard
        title={
          <>
            <LockIcon aria-hidden className="o-cant-open-ic" />
            You can't open this meeting
          </>
        }
        actions={
          <Link to="/" className={btnClass("primary")}>
            Go to your notes
          </Link>
        }
      >
        It's private, or it was deleted. If a teammate sent you this link, ask
        them to share the meeting with the team.
      </StatusCard>
    </div>
  );
}

type Meeting = NonNullable<Awaited<ReturnType<typeof getMeeting>>>;

function MeetingPage() {
  const { meeting, templates, prep } = Route.useLoaderData();
  const router = useRouter();
  const [view, setView] = useState<"notes" | "transcript" | "prep">("notes");
  const busy =
    meeting.status === "recording" || meeting.status === "processing";

  // While it records or the notes are being written, look again every few seconds.
  useEffect(() => {
    if (!busy) return;
    const timer = setInterval(() => router.invalidate(), 4000);
    return () => clearInterval(timer);
  }, [busy, router]);

  async function run(work: () => Promise<unknown>, failed: string) {
    try {
      await work();
      await router.invalidate();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : failed);
    }
  }

  return (
    <WorkspacePage
      reading
      parent={
        <Link to="/" className="o-crumb-link">
          Meetings
        </Link>
      }
      title={<Title meeting={meeting} run={run} />}
      actions={
        meeting.mine ? (
          <>
            <SharePopover meeting={meeting} run={run} />
            <MeetingMenu meeting={meeting} />
          </>
        ) : (
          <span className="o-mtg-by">Shared by {ownerLabel(meeting)}</span>
        )
      }
    >
      <div className="o-mtg-bar">
        <Seg
          label="Show"
          size="sm"
          value={view}
          onChange={setView}
          options={[
            { value: "notes", label: "Notes" },
            { value: "transcript", label: "Transcript" },
            ...(prep ? [{ value: "prep" as const, label: "Prep" }] : []),
          ]}
        />
        <DateChip meeting={meeting} />
        <FolderChip meeting={meeting} run={run} />
        <TemplateChip meeting={meeting} templates={templates} run={run} />
      </div>

      <Panel as="article" className="o-mtg-doc">
        {view === "prep" && prep ? (
          <PrepView prep={prep} />
        ) : view === "transcript" ? (
          <Transcript segments={meeting.segments} speakers={meeting.speakers} />
        ) : meeting.status === "processing" ? (
          // The template being tried is pinned only once the notes are
          // written, so the chip still names the earlier one: no name here.
          <SectionMessage
            compact
            icon={Waiting}
            title={
              meeting.notes ? "Rewriting the notes…" : "Writing the notes…"
            }
          />
        ) : meeting.status === "recording" ? (
          <SectionMessage
            compact
            icon={WaveformIcon}
            title="Taking notes. They're written when the meeting ends."
          />
        ) : meeting.notes ? (
          <>
            {meeting.status === "failed" && (
              <Note tone="warn">
                The notes couldn't be rewritten. These are the earlier ones,
                written with {meeting.template.name}.
              </Note>
            )}
            <Markdown text={meeting.notes.markdown} />
          </>
        ) : meeting.status === "failed" ? (
          <SectionMessage
            compact
            tone="bad"
            icon={WarningIcon}
            title="The notes couldn't be written."
          >
            Pick a template above to try again.
          </SectionMessage>
        ) : (
          <SectionMessage compact icon={NotePencilIcon} title="No notes." />
        )}
      </Panel>
    </WorkspacePage>
  );
}

/** A spinner in a message's icon slot, for the one job that is running. */
function Waiting() {
  return <Spinner />;
}

type Run = (work: () => Promise<unknown>, failed: string) => Promise<void>;

function Title({ meeting, run }: { meeting: Meeting; run: Run }) {
  const [title, setTitle] = useState(meeting.title);
  useEffect(() => setTitle(meeting.title), [meeting.title]);
  if (!meeting.mine) return meeting.title;
  const save = () => {
    const next = title.trim();
    if (!next || next === meeting.title) return setTitle(meeting.title);
    void run(
      () =>
        updateMeeting({ data: { id: meeting.id, change: { title: next } } }),
      "Couldn't rename it.",
    );
  };
  return (
    <input
      // data-slot keeps app.css's 16px input rule off this heading.
      data-slot="title-input"
      aria-label="Title"
      className="o-mtg-title"
      title={meeting.title}
      value={title}
      maxLength={255}
      onChange={(event) => setTitle(event.target.value)}
      onBlur={save}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
        if (event.key === "Escape") {
          setTitle(meeting.title);
          event.currentTarget.blur();
        }
      }}
    />
  );
}

function DateChip({ meeting }: { meeting: Meeting }) {
  const guests = meeting.attendees;
  const when = (
    <>
      <CalendarBlankIcon aria-hidden />
      {shortDate(meeting.startsAt)}, {timeOfDay(meeting.startsAt)}
      {guests.length > 0 && (
        <>
          <UsersIcon aria-hidden className="o-mtg-chip-gap" />
          {guests.length}
        </>
      )}
    </>
  );
  if (guests.length === 0) return <span className="o-mtg-chip">{when}</span>;
  return (
    <Popover>
      <PopoverTrigger
        className="o-mtg-chip"
        aria-label={`${shortDate(meeting.startsAt)}, ${timeOfDay(meeting.startsAt)}, ${guests.length} guests`}
      >
        {when}
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="o-mtg-pop w-[min(20rem,calc(100vw-32px))]"
      >
        <PopoverTitle>Guests</PopoverTitle>
        <ul className="o-mtg-guests">
          {guests.map((guest, i) => (
            <li key={i}>
              {guest.name ?? guest.email ?? "Guest"}
              {guest.name && guest.email && <span> · {guest.email}</span>}
              {guest.self && <span> (you)</span>}
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
}

function FolderChip({ meeting, run }: { meeting: Meeting; run: Run }) {
  const { folders, account } = useLoaderData({ from: "/_app" });
  const filed = new Set(meeting.folders.map((folder) => folder.id));
  const label =
    meeting.folders.length === 0
      ? "Add to folder"
      : meeting.folders.length === 1
        ? meeting.folders[0]!.name
        : `${meeting.folders[0]!.name} +${meeting.folders.length - 1}`;
  const groups = [
    { label: "My notes", items: folders.filter((f) => f.space === "private") },
    {
      label: account.user.orgName,
      items: folders.filter((f) => f.space === "team"),
    },
  ].filter((group) => group.items.length > 0);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="o-mtg-chip">
        <FolderIcon aria-hidden />
        <span className="o-mtg-chip-text">{label}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-56">
        {groups.length === 0 && (
          <p className="px-2 py-1.5 text-sm text-muted-foreground">
            No folders yet. Make one with + in the sidebar.
          </p>
        )}
        {groups.map((group, i) => (
          <DropdownMenuGroup key={group.label}>
            {i > 0 && <DropdownMenuSeparator />}
            <DropdownMenuLabel>{group.label}</DropdownMenuLabel>
            {group.items.map((folder) => {
              const locked =
                folder.space === "team" &&
                meeting.visibility === "private" &&
                !meeting.mine;
              return (
                <DropdownMenuCheckboxItem
                  key={folder.id}
                  checked={filed.has(folder.id)}
                  disabled={locked}
                  onCheckedChange={(checked) =>
                    run(async () => {
                      const ids = {
                        folderId: folder.id,
                        meetingId: meeting.id,
                      };
                      if (!checked) return removeFromFolder({ data: ids });
                      const result = await addToFolder({ data: ids });
                      if (result.shared) toast("Shared with the team.");
                    }, "Couldn't change the folder.")
                  }
                >
                  {folder.name}
                </DropdownMenuCheckboxItem>
              );
            })}
          </DropdownMenuGroup>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function TemplateChip({
  meeting,
  templates,
  run,
}: {
  meeting: Meeting;
  templates: Awaited<ReturnType<typeof listTemplates>>["templates"];
  run: Run;
}) {
  const content = (
    <>
      <LayoutIcon aria-hidden />
      {/* Named by its role: beside the folder chip, "Customer call" next to
          "Customer calls" read as a typo. */}
      <span className="o-mtg-chip-role">Template:</span>
      <span className="o-mtg-chip-text">{meeting.template.name}</span>
    </>
  );
  const changeable = meeting.mine && meeting.status !== "processing";
  if (!changeable) {
    return (
      <span
        className="o-mtg-chip"
        title="The template the notes were written with"
      >
        {content}
      </span>
    );
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="o-mtg-chip">
        {content}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-56">
        <DropdownMenuGroup>
          <DropdownMenuLabel>
            {meeting.status === "recording"
              ? "Write the notes with"
              : "Rewrite the notes with"}
          </DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={meeting.template.id}
            onValueChange={(templateId: string) => {
              if (
                templateId === meeting.template.id &&
                meeting.status !== "failed"
              )
                return;
              void run(async () => {
                const { rewriting } = await setMeetingTemplate({
                  data: { id: meeting.id, templateId },
                });
                if (rewriting) toast("Rewriting the notes…");
              }, "Couldn't change the template.");
            }}
          >
            {templates.map((template) => (
              <DropdownMenuRadioItem key={template.id} value={template.id}>
                {template.name}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function SharePopover({ meeting, run }: { meeting: Meeting; run: Run }) {
  const { account } = useLoaderData({ from: "/_app" });
  const [turningOff, setTurningOff] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  const team = meeting.visibility === "team";
  // This page's own address: it opens for a signed-in member, and only
  // while the meeting is shared with the team.
  const teamUrl = `${origin}/meetings/${meeting.id}`;
  return (
    <>
      <Popover>
        <PopoverTrigger className={btnClass("secondary")}>
          <UsersIcon aria-hidden />
          {team ? "Shared" : "Share"}
        </PopoverTrigger>
        <PopoverContent align="end" className="o-mtg-pop o-share w-80">
          <div className="o-share-sec">
            <div className="o-share-row">
              <span className="o-share-text">
                <span className="o-share-label" id="share-team-label">
                  Share with the team
                </span>
                <span className="o-share-desc">
                  Everyone in the workspace can read it.
                  {team && meeting.folders.length > 0
                    ? " Making it private takes it out of team folders."
                    : ""}
                </span>
              </span>
              <Switch
                aria-labelledby="share-team-label"
                checked={team}
                onCheckedChange={(checked) =>
                  run(
                    () =>
                      updateMeeting({
                        data: {
                          id: meeting.id,
                          change: { visibility: checked ? "team" : "private" },
                        },
                      }),
                    "Couldn't change who can see it.",
                  )
                }
              />
            </div>
            {team && (
              <>
                <div className="o-share-link">
                  <code aria-label="Team link">{teamUrl}</code>
                  <CopyButton
                    value={teamUrl}
                    label="Copy link"
                    successMessage="Link copied."
                  />
                </div>
                <span className="o-share-desc">
                  Only signed-in members of {account.user.orgName} can open this
                  link. They see the notes and the transcript.
                </span>
              </>
            )}
          </div>
          <div className="o-share-sec">
            <span className="o-share-label">Public link</span>
            <span className="o-share-desc">
              Anyone with this link can read the notes and the transcript,
              without signing in.
            </span>
            {meeting.shareLinks.map((link) => {
              const url = `${origin}/s/${link.id}`;
              return (
                <div key={link.id} className="o-share-link">
                  <code>{url}</code>
                  <CopyButton
                    value={url}
                    iconOnly
                    variant="quiet"
                    label="Copy link"
                    successMessage="Link copied."
                  />
                  <Btn
                    size="sm"
                    variant="danger"
                    onClick={() => setTurningOff(link.id)}
                  >
                    Turn off
                  </Btn>
                </div>
              );
            })}
            {meeting.shareLinks.length === 0 && (
              <Btn
                size="sm"
                className="self-start"
                icon={<LinkIcon aria-hidden />}
                onClick={() =>
                  run(async () => {
                    const link = await createShareLink({
                      data: { id: meeting.id },
                    });
                    if (link) {
                      await navigator.clipboard
                        .writeText(`${origin}/s/${link.id}`)
                        .then(() => toast("Link created and copied."))
                        .catch(() => toast("Link created."));
                    }
                  }, "Couldn't create a link.")
                }
              >
                Create public link
              </Btn>
            )}
          </div>
        </PopoverContent>
      </Popover>
      {turningOff ? (
        <ConfirmAction
          title={`Turn off the public link to “${meeting.title}”?`}
          confirmLabel="Turn off"
          pending={pending}
          onClose={() => setTurningOff(null)}
          onConfirm={async () => {
            setPending(true);
            await run(
              () =>
                revokeShareLink({
                  data: { id: meeting.id, linkId: turningOff },
                }),
              "Couldn't turn the link off.",
            );
            setPending(false);
            setTurningOff(null);
          }}
        >
          Anyone who has the link can't open the notes any more. You can create
          a new link after.
        </ConfirmAction>
      ) : null}
    </>
  );
}

function MeetingMenu({ meeting }: { meeting: Meeting }) {
  const router = useRouter();
  const navigate = useNavigate();
  const [deleting, setDeleting] = useState(false);
  const [pending, setPending] = useState(false);
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label="More actions"
          className={cn(btnClass("quiet"), "o-icon-btn")}
        >
          <DotsThreeIcon aria-hidden />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-40">
          <DropdownMenuItem
            variant="destructive"
            onClick={() => setDeleting(true)}
          >
            Delete meeting
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {deleting ? (
        <ConfirmAction
          title={`Delete “${meeting.title}”?`}
          confirmLabel="Delete"
          pending={pending}
          onClose={() => setDeleting(false)}
          onConfirm={async () => {
            setPending(true);
            try {
              await deleteMeeting({ data: { id: meeting.id } });
              await router.invalidate();
              await navigate({ to: "/" });
            } catch {
              toast.error("Couldn't delete the meeting.");
              setPending(false);
              setDeleting(false);
            }
          }}
        >
          The notes, transcript and public links go too. This can't be undone.
        </ConfirmAction>
      ) : null}
    </>
  );
}
