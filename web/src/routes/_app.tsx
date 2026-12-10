import { createFileRoute, Link, Outlet } from "@tanstack/react-router";
import { SidebarSimpleIcon } from "@phosphor-icons/react";
import { cn } from "cn";
import { AppSidebar } from "@/client/components/AppSidebar";
import { btnClass } from "@/client/components/optic";
import {
  SidebarInset,
  SidebarProvider,
  useSidebar,
} from "@talk/ui/components/sidebar";
import { listFolders } from "@/serverFunctions/folders";
import { getAccount } from "@/serverFunctions/home";

/** Every signed-in page: the sidebar, and on phones a top bar, then the page. */
export const Route = createFileRoute("/_app")({
  // Dates and day groups are the viewer's local time, which the Worker
  // doesn't know: load on the server, render in the browser.
  ssr: "data-only",
  loader: async () => {
    const [account, folders] = await Promise.all([getAccount(), listFolders()]);
    return { account, folders };
  },
  component: AppLayout,
});

function AppLayout() {
  const { account, folders } = Route.useLoaderData();
  return (
    <SidebarProvider className="h-[100dvh] min-h-0 overflow-hidden">
      <AppSidebar
        folders={folders}
        orgName={account.user.orgName}
        launcher={account.launcher}
      />
      {/* On desktop the page is a rounded canvas inset from the sidebar's
          ground (OpenSEO's AppShell); on phones it fills the screen. */}
      <SidebarInset className="o-canvas min-h-0 overflow-hidden">
        <MobileTopBar />
        <div className="min-h-0 flex-1 overflow-auto">
          <Outlet />
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}

/** OpenSEO's phone bar (src/client/layout/AppShell.tsx): the drawer and the name. */
function MobileTopBar() {
  const { toggleSidebar } = useSidebar();
  return (
    // An installed iOS web app draws under the status bar, so the bar pads
    // itself below it.
    <div className="flex shrink-0 items-center gap-1 border-b border-border bg-card px-2 pt-[calc(env(safe-area-inset-top)+--spacing(1.5))] pb-1.5 md:hidden">
      <button
        type="button"
        aria-label="Toggle sidebar"
        className={cn(btnClass("quiet", "sm"), "o-icon-btn")}
        onClick={toggleSidebar}
      >
        <SidebarSimpleIcon aria-hidden />
      </button>
      <Link to="/" className="ml-1 font-semibold text-foreground">
        Scribe
      </Link>
    </div>
  );
}
