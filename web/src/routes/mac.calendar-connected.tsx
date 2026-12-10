import { createFileRoute } from "@tanstack/react-router";
import { cn } from "cn";
import { useEffect } from "react";
import { AuthPageCard, AuthPageShell } from "@/client/components/AuthPage";
import { btnClass } from "@/client/components/optic";
import { openMacAppLink } from "@/client/lib/mac-app-link";

// Where the Gateway sends the browser after the Mac app's "Connect Google
// Calendar" (the connectUrl /api/v1 hands out): back to the Mac app, which
// reads the calendar again when its window comes up.
export const Route = createFileRoute("/mac/calendar-connected")({
  head: () => ({ meta: [{ title: "Google Calendar connected" }] }),
  component: CalendarConnected,
});

function CalendarConnected() {
  // The browser asks before it opens the app; the button is there if it doesn't.
  useEffect(() => {
    window.location.href = openMacAppLink;
  }, []);
  return (
    <AuthPageShell>
      <AuthPageCard
        title="Google Calendar is connected"
        helperText="Your upcoming meetings are in EveryApp now. You can close this tab."
      >
        <a
          href={openMacAppLink}
          className={cn(btnClass("primary", "lg"), "w-full")}
        >
          Open EveryApp
        </a>
      </AuthPageCard>
    </AuthPageShell>
  );
}
