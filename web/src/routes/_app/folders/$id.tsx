import {
  createFileRoute,
  notFound,
  useNavigate,
  useRouter,
} from "@tanstack/react-router";
import { DotsThreeIcon, FolderOpenIcon, PlusIcon } from "@phosphor-icons/react";
import { cn } from "cn";
import { useState } from "react";
import { toast } from "sonner";
import { AddNotesDialog } from "@/client/components/AddNotesDialog";
import { FolderNameDialog } from "@/client/components/FolderNameDialog";
import { MeetingList } from "@/client/components/MeetingList";
import {
  Btn,
  btnClass,
  ConfirmAction,
  SectionMessage,
} from "@/client/components/optic";
import { TemplateSelect } from "@/client/components/TemplateSelect";
import { Section, WorkspacePage } from "@/client/components/WorkspacePage";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@talk/ui/components/dropdown-menu";
import {
  deleteFolder,
  getFolder,
  removeFromFolder,
  updateFolder,
} from "@/serverFunctions/folders";
import { listMeetings } from "@/serverFunctions/meetings";
import { listTemplates } from "@/serverFunctions/templates";

export const Route = createFileRoute("/_app/folders/$id")({
  loader: async ({ params }) => {
    const [folder, meetings, templates] = await Promise.all([
      getFolder({ data: { id: params.id } }),
      listMeetings({ data: { folderId: params.id } }),
      listTemplates(),
    ]);
    if (!folder) throw notFound();
    return { folder, meetings, templates };
  },
  head: ({ loaderData }) => ({
    meta: [{ title: `${loaderData?.folder.name ?? "Folder"} · Scribe` }],
  }),
  component: FolderPage,
});

function FolderPage() {
  const { folder, meetings, templates } = Route.useLoaderData();
  const router = useRouter();
  const navigate = useNavigate();
  const [renaming, setRenaming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [adding, setAdding] = useState(false);

  async function run(work: () => Promise<unknown>, failed: string) {
    try {
      await work();
      await router.invalidate();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : failed);
    }
  }

  const team = folder.space === "team";
  // A team folder's template applies to everyone's notes: only shared ones.
  const choices = team
    ? templates.templates.filter((template) => template.visibility === "team")
    : templates.templates;
  return (
    <WorkspacePage
      title={folder.name}
      description={
        team
          ? "Team folder: everyone on the team sees it and the notes in it."
          : "Private folder: only you see it."
      }
      actions={
        <>
          <Btn
            variant="primary"
            icon={<PlusIcon aria-hidden />}
            onClick={() => setAdding(true)}
          >
            Add notes
          </Btn>
          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label="Folder actions"
              className={cn(btnClass("quiet"), "o-icon-btn")}
            >
              <DotsThreeIcon aria-hidden />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-40">
              <DropdownMenuItem onClick={() => setRenaming(true)}>
                Rename
              </DropdownMenuItem>
              <DropdownMenuItem
                variant="destructive"
                onClick={() => setDeleting(true)}
              >
                Delete folder
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </>
      }
    >
      <Section
        title="Notes"
        count={meetings.length || undefined}
        flush
        className="o-notes"
        actions={
          <label className="o-folder-tpl">
            <span>Notes template</span>
            <TemplateSelect
              templates={choices}
              value={
                choices.some(
                  (template) => template.id === folder.defaultTemplateId,
                )
                  ? folder.defaultTemplateId
                  : null
              }
              autoLabel="Each person's default"
              className="w-52"
              onChange={(templateId) =>
                run(
                  () =>
                    updateFolder({
                      data: {
                        id: folder.id,
                        change: { defaultTemplateId: templateId },
                      },
                    }),
                  "Couldn't set the template.",
                )
              }
            />
          </label>
        }
      >
        {meetings.length === 0 ? (
          <SectionMessage
            compact
            icon={FolderOpenIcon}
            title="No notes here yet"
          >
            Add meetings to this folder to keep them together
            {team ? " and share them with the team" : ""}.
          </SectionMessage>
        ) : (
          <MeetingList
            label={folder.name}
            meetings={meetings}
            actions={(meeting) => (
              <DropdownMenu>
                <DropdownMenuTrigger
                  aria-label={`${meeting.title} actions`}
                  className={cn(btnClass("quiet", "sm"), "o-icon-btn")}
                >
                  <DotsThreeIcon aria-hidden />
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="end"
                  className="w-max min-w-44 max-w-80"
                >
                  <DropdownMenuItem
                    disabled={removing}
                    onClick={async () => {
                      setRemoving(true);
                      try {
                        await run(
                          () =>
                            removeFromFolder({
                              data: {
                                folderId: folder.id,
                                meetingId: meeting.id,
                              },
                            }),
                          "Couldn't remove it.",
                        );
                      } finally {
                        setRemoving(false);
                      }
                    }}
                  >
                    Remove from {folder.name}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          />
        )}
      </Section>

      {adding ? (
        <AddNotesDialog
          onClose={() => setAdding(false)}
          folder={folder}
          inFolder={new Set(meetings.map((meeting) => meeting.id))}
          onAdded={() => router.invalidate()}
        />
      ) : null}
      {renaming ? (
        <FolderNameDialog
          onClose={() => setRenaming(false)}
          title="Rename folder"
          submitLabel="Rename"
          initialName={folder.name}
          onSubmit={async (name) => {
            await run(
              () => updateFolder({ data: { id: folder.id, change: { name } } }),
              "Couldn't rename the folder.",
            );
            setRenaming(false);
          }}
        />
      ) : null}
      {deleting ? (
        <ConfirmAction
          title={`Delete “${folder.name}”?`}
          confirmLabel="Delete folder"
          onClose={() => setDeleting(false)}
          pending={removing}
          onConfirm={async () => {
            setRemoving(true);
            try {
              await deleteFolder({ data: { id: folder.id } });
              await router.invalidate();
              await navigate({ to: "/" });
            } catch {
              toast.error("Couldn't delete the folder.");
              setRemoving(false);
              setDeleting(false);
            }
          }}
        >
          The notes in it stay, and keep who they're shared with.
        </ConfirmAction>
      ) : null}
    </WorkspacePage>
  );
}
