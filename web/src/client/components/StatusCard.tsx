// OpenSEO's StatusCard (src/client/components/StatusCard.tsx at the SHA in
// src/client/components/optic/README.md).
import type { ReactNode } from "react";
import { cn } from "cn";
import { Panel } from "@/client/components/optic";
import { OpticFinish } from "@/client/features/optic/OpticFinish";

/**
 * A card that stands in for a whole page: not found, a crash or an auth
 * failure. These render inside the app shell or on their own (the root error
 * and not-found routes), so the card turns the Optic finish on itself.
 */
export function StatusCard({
  title,
  children,
  actions,
  centered = false,
}: {
  title?: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
  /** Centered text and actions. */
  centered?: boolean;
}) {
  return (
    <>
      <OpticFinish />
      <Panel as="div" className={cn("o-status", centered && "o-status-center")}>
        {title ? <h2 className="o-status-title">{title}</h2> : null}
        {children ? <div className="o-status-body">{children}</div> : null}
        {actions ? <div className="o-status-actions">{actions}</div> : null}
      </Panel>
    </>
  );
}
