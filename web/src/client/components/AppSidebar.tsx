import {
  Link,
  useLocation,
  useNavigate,
  useRouter,
} from "@tanstack/react-router";
import type { LinkOptions } from "@tanstack/react-router";
import {
  CalendarBlankIcon,
  CaretLeftIcon,
  FolderIcon,
  GearSixIcon,
  LayoutIcon,
  PlusIcon,
  UsersIcon,
} from "@phosphor-icons/react";
import { type ComponentType, useState } from "react";
import { toast } from "sonner";
import { FolderNameDialog } from "@/client/components/FolderNameDialog";
import { NewNoteButton } from "@/client/components/NewNoteButton";
import { Wordmark } from "@/client/components/Wordmark";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupAction,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@talk/ui/components/sidebar";
import type { Folder as FolderRow } from "@/api/contract";
import { createFolder } from "@/serverFunctions/folders";

// OpenSEO's sidebar row (src/client/components/Sidebar.tsx); Optic restyles
// the current row as a flat fill with the icon in the accent.
const navButtonClass =
  "relative text-sidebar-foreground/70 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground data-active:bg-sidebar-accent data-active:text-sidebar-accent-foreground data-active:before:absolute data-active:before:inset-y-1 data-active:before:left-0 data-active:before:w-[3px] data-active:before:rounded-r-full data-active:before:bg-primary";

function NavLink({
  icon: Icon,
  label,
  link,
  alsoActiveOn,
}: {
  icon: ComponentType<{ className?: string }>;
  label: string;
  link: LinkOptions;
  /** Paths under this item that aren't its route (a meeting under Meetings). */
  alsoActiveOn?: string[];
}) {
  const { setOpenMobile } = useSidebar();
  const pathname = useLocation({ select: (location) => location.pathname });
  const under = alsoActiveOn?.some((path) => pathname.startsWith(path));
  return (
    <SidebarMenuItem>
      <Link
        {...link}
        activeOptions={{ includeSearch: false, ...link.activeOptions }}
        onClick={() => setOpenMobile(false)}
      >
        {({ isActive }) => (
          <SidebarMenuButton
            render={<span />}
            isActive={isActive || under}
            className={navButtonClass}
          >
            <Icon className="size-4" />
            <span className="truncate">{label}</span>
          </SidebarMenuButton>
        )}
      </Link>
    </SidebarMenuItem>
  );
}

function FolderGroup({
  label,
  folders,
  onAdd,
  empty,
}: {
  label: string;
  folders: FolderRow[];
  onAdd: () => void;
  empty: string;
}) {
  return (
    <SidebarGroup className="py-1">
      <SidebarGroupLabel className="h-7">{label}</SidebarGroupLabel>
      {/* On the label's line, in its ink; an empty group offers its own row. */}
      {folders.length > 0 && (
        <SidebarGroupAction
          title={`New folder in ${label}`}
          onClick={onAdd}
          className="top-2 text-sidebar-foreground/70"
        >
          <PlusIcon />
          <span className="sr-only">New folder in {label}</span>
        </SidebarGroupAction>
      )}
      <SidebarGroupContent>
        <SidebarMenu>
          {folders.map((folder) => (
            <NavLink
              key={folder.id}
              icon={FolderIcon}
              label={folder.name}
              link={{ to: "/folders/$id", params: { id: folder.id } }}
            />
          ))}
          {folders.length === 0 && (
            <SidebarMenuItem>
              <SidebarMenuButton
                onClick={onAdd}
                className="text-sidebar-foreground/60 hover:text-sidebar-foreground"
              >
                <PlusIcon className="size-4" />
                <span className="truncate">{empty}</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          )}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  );
}

export function AppSidebar({
  folders,
  orgName,
  launcher,
}: {
  folders: FolderRow[];
  orgName: string;
  launcher: string;
}) {
  const router = useRouter();
  const navigate = useNavigate();
  const { setOpenMobile } = useSidebar();
  const [adding, setAdding] = useState<"private" | "team" | null>(null);

  async function add(name: string) {
    if (!adding) return;
    try {
      const folder = await createFolder({ data: { name, space: adding } });
      setAdding(null);
      setOpenMobile(false);
      await router.invalidate();
      await navigate({ to: "/folders/$id", params: { id: folder.id } });
    } catch {
      toast.error("Couldn't create the folder.");
    }
  }

  return (
    <Sidebar variant="inset" collapsible="offcanvas" className="md:!p-0">
      <SidebarHeader className="gap-0 px-2 pb-1 pt-2">
        {/* The way back up, first in the sidebar as in every Every App app. */}
        <a
          href={launcher}
          aria-label="Back to Every App"
          className="mb-1 inline-flex h-7 w-fit items-center gap-0.5 rounded-md pl-0.5 pr-2 text-sm text-sidebar-foreground/60 transition-colors hover:text-sidebar-foreground"
        >
          <CaretLeftIcon className="size-4" aria-hidden />
          <span>Every App</span>
        </a>
        <Link
          to="/"
          onClick={() => setOpenMobile(false)}
          className="o-brand o-brand-sm px-2 pb-3 pt-0.5"
        >
          <Wordmark />
        </Link>
        <NewNoteButton />
      </SidebarHeader>

      <SidebarContent>
        <nav aria-label="Main navigation">
          <SidebarGroup className="py-1">
            <SidebarGroupContent>
              <SidebarMenu>
                <NavLink
                  icon={CalendarBlankIcon}
                  label="Meetings"
                  link={{ to: "/", activeOptions: { exact: true } }}
                  alsoActiveOn={["/meetings/", "/prep/"]}
                />
                <NavLink
                  icon={UsersIcon}
                  label="Shared with me"
                  link={{ to: "/shared" }}
                />
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
          <FolderGroup
            label="My notes"
            folders={folders.filter((folder) => folder.space === "private")}
            onAdd={() => setAdding("private")}
            empty="New private folder"
          />
          <FolderGroup
            label={orgName}
            folders={folders.filter((folder) => folder.space === "team")}
            onAdd={() => setAdding("team")}
            empty="New team folder"
          />
        </nav>
      </SidebarContent>

      <SidebarFooter className="gap-0 border-t border-sidebar-border pb-safe">
        <SidebarMenu>
          <NavLink
            icon={LayoutIcon}
            label="Templates"
            link={{ to: "/templates" }}
          />
          <NavLink
            icon={GearSixIcon}
            label="Settings"
            link={{ to: "/settings" }}
          />
        </SidebarMenu>
      </SidebarFooter>

      {adding ? (
        <FolderNameDialog
          onClose={() => setAdding(null)}
          title={adding === "team" ? `New folder in ${orgName}` : "New folder"}
          description={
            adding === "team"
              ? "Everyone on the team sees this folder and the notes in it."
              : "Only you see this folder."
          }
          submitLabel="Create folder"
          onSubmit={add}
        />
      ) : null}
    </Sidebar>
  );
}
