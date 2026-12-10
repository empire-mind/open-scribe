import { PlusIcon } from "@phosphor-icons/react";
import { cn } from "cn";
import { toast } from "sonner";
import { btnClass } from "@/client/components/optic";
import { takeNotesLink } from "@/client/lib/mac-app-link";

/** Starts notes now in the Mac app. In the sidebar, under Scribe's name. */
export function NewNoteButton() {
  return (
    <a
      href={takeNotesLink()}
      className={cn(btnClass("secondary", "sm"), "o-new-note")}
      onClick={() =>
        toast("Opening the Mac app…", {
          description: "Nothing happened? Set up the Mac app in Settings.",
        })
      }
    >
      <PlusIcon aria-hidden />
      New note
    </a>
  );
}
