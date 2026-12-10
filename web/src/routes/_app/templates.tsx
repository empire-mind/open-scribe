import { createFileRoute, useRouter } from "@tanstack/react-router";
import { DotsThreeIcon, PlusIcon } from "@phosphor-icons/react";
import { cn } from "cn";
import { useId, useState } from "react";
import { toast } from "sonner";
import {
  Btn,
  btnClass,
  ConfirmAction,
  DataGrid,
  GlassDialog,
  type GridColumn,
} from "@/client/components/optic";
import { Section, WorkspacePage } from "@/client/components/WorkspacePage";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@talk/ui/components/dropdown-menu";
import { Field, FieldLabel } from "@talk/ui/components/field";
import { Input } from "@talk/ui/components/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@talk/ui/components/select";
import { Textarea } from "@talk/ui/components/textarea";
import type { Template } from "@/api/contract";
import {
  createTemplate,
  deleteTemplate,
  listTemplates,
  setDefaultTemplate,
  updateTemplate,
} from "@/serverFunctions/templates";

export const Route = createFileRoute("/_app/templates")({
  loader: () => listTemplates(),
  head: () => ({ meta: [{ title: "Templates · Scribe" }] }),
  component: Templates,
});

/** What the editor opens with: a template to edit, or a draft to create. */
type Editing =
  | { mode: "edit"; template: Template }
  | { mode: "create"; draft: Pick<Template, "name" | "instructions"> };

type Row = Template & { isDefault: boolean };

const COLUMNS: GridColumn<Row>[] = [
  {
    id: "name",
    header: "Template",
    width: "minmax(140px, 280px)",
    cell: (template) => (
      <span className="o-tpl-name">
        <span title={template.name}>{template.name}</span>
        {template.isDefault ? (
          <span className="o-ws-tag o-ws-tag-accent">Default</span>
        ) : null}
        {!template.builtIn && template.visibility === "team" ? (
          <span className="o-ws-tag">Team</span>
        ) : null}
      </span>
    ),
  },
  {
    id: "instructions",
    header: "Instructions",
    width: "minmax(160px, 1fr)",
    hideBelow: 640,
    cell: (template) => (
      <span className="o-mt-muted" title={template.instructions}>
        {template.instructions}
      </span>
    ),
  },
];

const copyOf = (template: Template): Editing => ({
  mode: "create",
  draft: {
    name: `${template.name} (copy)`,
    instructions: template.instructions,
  },
});

function Templates() {
  const { templates, defaultTemplateId } = Route.useLoaderData();
  const router = useRouter();
  const [editing, setEditing] = useState<Editing | null>(null);
  const [deleting, setDeleting] = useState<Template | null>(null);
  const [pending, setPending] = useState(false);

  async function run(work: () => Promise<unknown>, failed: string) {
    try {
      await work();
      await router.invalidate();
      return true;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : failed);
      return false;
    }
  }

  return (
    <WorkspacePage
      title="Templates"
      description="A template decides how notes are written: the sections, the detail, what to pull out. Pick one per meeting, per folder, or as your default."
      actions={
        <Btn
          variant="primary"
          icon={<PlusIcon aria-hidden />}
          onClick={() =>
            setEditing({
              mode: "create",
              draft: { name: "", instructions: "" },
            })
          }
        >
          New template
        </Btn>
      }
    >
      <Section
        title="Templates"
        count={templates.length}
        flush
        className="o-tpls"
      >
        <DataGrid
          label="Templates"
          columns={COLUMNS}
          rows={templates.map((template) => ({
            ...template,
            isDefault: template.id === defaultTemplateId,
          }))}
          getRowId={(template) => template.id}
          onRowOpen={(template) =>
            setEditing(
              template.mine ? { mode: "edit", template } : copyOf(template),
            )
          }
          actionsWidth="48px"
          rowActions={(template) => (
            <DropdownMenu>
              <DropdownMenuTrigger
                aria-label={`${template.name} actions`}
                className={cn(btnClass("quiet", "sm"), "o-icon-btn")}
              >
                <DotsThreeIcon aria-hidden />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="min-w-44">
                {!template.isDefault && (
                  <DropdownMenuItem
                    onClick={() =>
                      run(
                        () =>
                          setDefaultTemplate({
                            data: { templateId: template.id },
                          }),
                        "Couldn't set the default.",
                      )
                    }
                  >
                    Make my default
                  </DropdownMenuItem>
                )}
                {template.mine && (
                  <DropdownMenuItem
                    onClick={() => setEditing({ mode: "edit", template })}
                  >
                    Edit
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem onClick={() => setEditing(copyOf(template))}>
                  Duplicate
                </DropdownMenuItem>
                {template.mine && (
                  <DropdownMenuItem
                    variant="destructive"
                    onClick={() => setDeleting(template)}
                  >
                    Delete
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        />
      </Section>

      {deleting ? (
        <ConfirmAction
          title={`Delete “${deleting.name}”?`}
          confirmLabel="Delete"
          pending={pending}
          onClose={() => setDeleting(null)}
          onConfirm={async () => {
            setPending(true);
            await run(
              () => deleteTemplate({ data: { id: deleting.id } }),
              "Couldn't delete it.",
            );
            setPending(false);
            setDeleting(null);
          }}
        >
          {deleting.visibility === "team"
            ? "No one on the team can pick it anymore. "
            : ""}
          Notes already written stay as they are; folders and meetings that used
          it fall back to the next template.
        </ConfirmAction>
      ) : null}

      {editing ? (
        <TemplateEditor
          editing={editing}
          onClose={() => setEditing(null)}
          onSave={async (values) => {
            const saved = await run(
              () =>
                editing.mode === "edit"
                  ? updateTemplate({
                      data: { id: editing.template.id, change: values },
                    })
                  : createTemplate({ data: values }),
              "Couldn't save the template.",
            );
            // On failure the editor stays open, so nothing typed is lost.
            if (saved) setEditing(null);
          }}
        />
      ) : null}
    </WorkspacePage>
  );
}

const VISIBILITY_ITEMS = [
  { value: "private", label: "Only me" },
  { value: "team", label: "Everyone on the team" },
];

function TemplateEditor({
  editing,
  onClose,
  onSave,
}: {
  editing: Editing;
  onClose: () => void;
  onSave: (values: {
    name: string;
    instructions: string;
    visibility: "private" | "team";
  }) => Promise<void>;
}) {
  const source = editing.mode === "edit" ? editing.template : editing.draft;
  const [name, setName] = useState(source.name);
  const [instructions, setInstructions] = useState(source.instructions);
  const [visibility, setVisibility] = useState<"private" | "team">(
    editing.mode === "edit" ? editing.template.visibility : "private",
  );
  const [pending, setPending] = useState(false);
  const ids = { name: useId(), instructions: useId(), visibility: useId() };

  const valid = name.trim() && instructions.trim();
  return (
    <GlassDialog
      size="lg"
      title={editing.mode === "edit" ? "Edit template" : "New template"}
      description="Say which sections to write and what goes in each, in plain words. The notes follow it."
      busy={pending}
      onClose={onClose}
    >
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          if (!valid) return;
          setPending(true);
          try {
            await onSave({
              name: name.trim(),
              instructions: instructions.trim(),
              visibility,
            });
          } finally {
            setPending(false);
          }
        }}
      >
        <Field>
          <FieldLabel htmlFor={ids.name}>Name</FieldLabel>
          <Input
            id={ids.name}
            autoFocus
            placeholder="Sales discovery call"
            value={name}
            maxLength={80}
            onChange={(event) => setName(event.target.value)}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor={ids.instructions}>Instructions</FieldLabel>
          <Textarea
            id={ids.instructions}
            rows={8}
            placeholder={`Sections, in order: "## Their goals", "## Budget and timeline", "## Next steps" (bullets as "- [ ] owner: task").`}
            value={instructions}
            maxLength={4000}
            onChange={(event) => setInstructions(event.target.value)}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor={ids.visibility}>Who can use it</FieldLabel>
          <Select
            items={VISIBILITY_ITEMS}
            value={visibility}
            onValueChange={(next) => {
              if (next === "private" || next === "team") setVisibility(next);
            }}
          >
            <SelectTrigger id={ids.visibility} className="w-full sm:w-64">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {VISIBILITY_ITEMS.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <div className="o-dialog-actions">
          <Btn variant="quiet" disabled={pending} onClick={onClose}>
            Cancel
          </Btn>
          <Btn
            type="submit"
            variant="primary"
            pending={pending}
            disabled={!valid}
          >
            Save
          </Btn>
        </div>
      </form>
    </GlassDialog>
  );
}
