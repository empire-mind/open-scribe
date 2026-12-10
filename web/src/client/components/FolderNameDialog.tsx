import { useId, useState } from "react";
import { Btn, GlassDialog } from "@/client/components/optic";
import { Field, FieldLabel } from "@talk/ui/components/field";
import { Input } from "@talk/ui/components/input";

/** Name a new folder, or rename one. Render it only while open. */
export function FolderNameDialog({
  onClose,
  title,
  description,
  submitLabel,
  initialName = "",
  onSubmit,
}: {
  onClose: () => void;
  title: string;
  description?: string;
  submitLabel: string;
  initialName?: string;
  onSubmit: (name: string) => Promise<void>;
}) {
  const inputId = useId();
  const [name, setName] = useState(initialName);
  const [pending, setPending] = useState(false);
  const next = name.trim();
  return (
    <GlassDialog
      title={title}
      description={description}
      closeButton
      busy={pending}
      onClose={onClose}
    >
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          if (!next) return;
          setPending(true);
          try {
            await onSubmit(next);
          } finally {
            setPending(false);
          }
        }}
      >
        <Field>
          <FieldLabel htmlFor={inputId}>Folder name</FieldLabel>
          <Input
            id={inputId}
            autoFocus
            placeholder="Customer calls"
            value={name}
            maxLength={80}
            onChange={(event) => setName(event.target.value)}
          />
        </Field>
        <div className="o-dialog-actions">
          <Btn variant="quiet" disabled={pending} onClick={onClose}>
            Cancel
          </Btn>
          <Btn
            type="submit"
            variant="primary"
            pending={pending}
            disabled={!next || next === initialName}
          >
            {submitLabel}
          </Btn>
        </div>
      </form>
    </GlassDialog>
  );
}
