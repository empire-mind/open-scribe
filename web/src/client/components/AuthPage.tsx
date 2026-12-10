// The frame of the pages outside the app shell, from OpenSEO's
// src/client/features/auth/AuthPage.tsx (the SHA is in
// src/client/components/optic/README.md): the lockup above a glass card.
import type { ReactNode } from "react";
import { Panel } from "@/client/components/optic";
import { Wordmark } from "@/client/components/Wordmark";
import { OpticFinish } from "@/client/features/optic/OpticFinish";

/** Scribe's mark and name, the same on every page outside the app. */
function BrandLockup() {
  return (
    <div className="o-brand">
      <Wordmark />
    </div>
  );
}

export function AuthPageCard({
  title,
  helperText,
  children,
}: {
  title: string;
  helperText?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="o-auth-stack">
      <BrandLockup />
      <Panel as="main" className="o-auth-panel">
        <div className="o-auth-card">
          <div className="o-auth-head">
            <h1 className="o-auth-title">{title}</h1>
            {helperText ? <p className="o-auth-helper">{helperText}</p> : null}
          </div>
          {children ? <div className="o-auth-body">{children}</div> : null}
        </div>
      </Panel>
    </div>
  );
}

/** A page outside the app shell: the Optic finish and a centred column. */
export function AuthPageShell({ children }: { children: ReactNode }) {
  return (
    // A scroll container whose content hangs from a fixed height near the
    // top, so the lockup stays put whatever the card's height.
    <div className="o-area-auth flex h-[100dvh] flex-col items-center overflow-y-auto p-4">
      <OpticFinish />
      <div className="o-auth-shell-in flex w-full flex-col items-center">
        {children}
      </div>
    </div>
  );
}
