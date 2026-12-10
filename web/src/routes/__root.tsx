import {
  createRootRoute,
  HeadContent,
  Link,
  Scripts,
  useRouter,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { IconContext } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import { Toaster } from "sonner";
import { TooltipProvider } from "@talk/ui/components/tooltip";
import {
  themePreferenceInitScript,
  useThemePreference,
} from "@talk/ui/lib/theme";
import { AuthPageCard, AuthPageShell } from "@/client/components/AuthPage";
import { Btn, btnClass } from "@/client/components/optic";
import { StatusCard } from "@/client/components/StatusCard";
import { OpticFinish } from "@/client/features/optic/OpticFinish";
import appCss from "@/styles/app.css?url";
import fontUrl from "@/styles/fonts/instrument-sans-latin.woff2?url";

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      {
        name: "viewport",
        content: "width=device-width, initial-scale=1, viewport-fit=cover",
      },
      // Keep: the onboarding loop's verifier reads it on the deployed app's page.
      { name: "apple-mobile-web-app-capable", content: "yes" },
      {
        name: "apple-mobile-web-app-status-bar-style",
        content: "black-translucent",
      },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      // The app's font. Signed-in pages render in the browser, so without
      // this the browser asks for it only once text is on screen and rewraps
      // every line when it swaps. Latin only; latin-ext stays on demand.
      {
        rel: "preload",
        as: "font",
        type: "font/woff2",
        href: fontUrl,
        crossOrigin: "anonymous",
      },
      // The launcher icon on a pale tile (public/favicon.svg); the .ico is the
      // fallback and what a browser asks for by default.
      { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
      { rel: "alternate icon", href: "/favicon.ico" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
    ],
  }),
  errorComponent: RootError,
  notFoundComponent: RootNotFound,
  shellComponent: RootDocument,
});

// An address no route matches renders here, outside the app shell, in the
// frame of the other pages outside the app (as OpenSEO's does).
function RootNotFound() {
  return (
    <AuthPageShell>
      <AuthPageCard
        title="404"
        helperText="The page you are looking for does not exist."
      >
        <Link to="/" className={btnClass("secondary", "lg")}>
          Home
        </Link>
      </AuthPageCard>
    </AuthPageShell>
  );
}

function RootError(_: ErrorComponentProps) {
  const router = useRouter();
  return (
    <div className="flex h-[100dvh] items-center justify-center p-4">
      <StatusCard
        centered
        actions={
          <>
            <Btn
              size="sm"
              variant="primary"
              onClick={() => void router.invalidate()}
            >
              Try again
            </Btn>
            <Link to="/" className={btnClass("secondary", "sm")}>
              Home
            </Link>
          </>
        }
      >
        <p className="o-status-error">
          Something went wrong. Please try again.
        </p>
      </StatusCard>
    </div>
  );
}

/** Toasts in the app's theme; "system" follows the OS like the app does. */
function ThemedToaster() {
  const { themePreference } = useThemePreference();
  return (
    <Toaster
      theme={themePreference}
      position="bottom-right"
      mobileOffset={{ bottom: 100 }}
    />
  );
}

// Bold weight everywhere. Icons without a size of their own render at 24px,
// not Phosphor's 1em (as in OpenSEO).
const ICON_DEFAULTS = { size: 24, weight: "bold" } as const;

function RootDocument({ children }: { children: ReactNode }) {
  return (
    // Every page wears Optic. The attribute is in the HTML, so a page the
    // server renders (the public share page) paints in it from the start;
    // OpticFinish adds the lit ground once it runs.
    <html lang="en" data-finish="optic" suppressHydrationWarning>
      <head>
        <script
          nonce={useRouter().options.ssr?.nonce}
          dangerouslySetInnerHTML={{ __html: themePreferenceInitScript }}
        />
        <HeadContent />
      </head>
      <body>
        <IconContext.Provider value={ICON_DEFAULTS}>
          <TooltipProvider>
            <OpticFinish />
            {children}
            <ThemedToaster />
          </TooltipProvider>
        </IconContext.Provider>
        <Scripts />
      </body>
    </html>
  );
}
