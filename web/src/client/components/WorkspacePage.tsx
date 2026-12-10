// The workspace layout from OpenSEO's src/client/features/settings/optic/
// layout.tsx (the SHA is in src/client/components/optic/README.md): the parts
// Scribe uses. Its styles are src/styles/optic/workspace.css.
import { useId, type ReactNode } from "react";
import { CheckCircleIcon, InfoIcon, WarningIcon } from "@phosphor-icons/react";
import { cn } from "cn";
import { PageFrame, PageHead, Panel } from "@/client/components/optic";

/**
 * A workspace page: the Optic frame, the shared page head (title, one line of
 * description, actions), then the panels. Settings-type pages keep a readable
 * column width; `wide` uses the full content width (lists).
 */
export function WorkspacePage({
  title,
  parent,
  meta,
  description,
  actions,
  wide = false,
  reading = false,
  children,
}: {
  title: ReactNode;
  /** For a page inside another: the breadcrumb link before the title. */
  parent?: ReactNode;
  meta?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  wide?: boolean;
  /** A document at a reading width: the head ends on the document's edge. */
  reading?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "o-area-workspace",
        wide && "o-ws-wide",
        reading && "o-ws-reading",
      )}
    >
      <PageFrame
        head={
          <div className="o-ws-top">
            <PageHead
              parent={parent}
              meta={meta}
              title={title}
              description={description}
              actions={actions}
            />
          </div>
        }
      >
        {children}
      </PageFrame>
    </div>
  );
}

/**
 * One section: a flat panel with a title, an optional line under it and
 * actions on the right, then rows, a list or a form.
 */
export function Section({
  title,
  count,
  description,
  actions,
  flush = false,
  className,
  children,
}: {
  title: ReactNode;
  count?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  /** The body has no side padding: a table or a list of strips. */
  flush?: boolean;
  className?: string;
  children?: ReactNode;
}) {
  const titleId = useId();
  return (
    <section className="o-ws-sec-wrap">
      <Panel className={cn("o-ws-sec", className)} labelledBy={titleId}>
        <header className="o-ws-sec-head">
          <div className="o-ws-sec-title">
            <h2 className="o-panel-title" id={titleId}>
              {title}
              {count != null ? <span className="o-count">{count}</span> : null}
            </h2>
            {description ? <p>{description}</p> : null}
          </div>
          {actions ? <div className="o-ws-sec-actions">{actions}</div> : null}
        </header>
        {children ? (
          <div className={cn("o-ws-sec-body", flush && "o-ws-flush")}>
            {children}
          </div>
        ) : null}
      </Panel>
    </section>
  );
}

/**
 * One setting: its name and what it does on the left, the control on the
 * right. `field` gives the control a fixed column for text fields; `htmlFor`
 * makes the name the control's label. `hint` sits under the control.
 */
export function Row({
  label,
  description,
  htmlFor,
  field = false,
  hint,
  children,
}: {
  label: ReactNode;
  description?: ReactNode;
  htmlFor?: string;
  field?: boolean;
  hint?: ReactNode;
  children?: ReactNode;
}) {
  const Label = htmlFor ? "label" : "div";
  return (
    <div className={cn("o-ws-row", field && "o-ws-row-field")}>
      <div className="o-ws-row-text">
        <Label className="o-ws-row-label" htmlFor={htmlFor}>
          {label}
        </Label>
        {description ? (
          <div className="o-ws-row-desc">{description}</div>
        ) : null}
      </div>
      {children || hint ? (
        <div className="o-ws-row-ctl">
          {children}
          {hint ? <p className="o-ws-hint">{hint}</p> : null}
        </div>
      ) : null}
    </div>
  );
}

/**
 * A tinted line inside a section: warn, bad, ok or info. `icon` replaces the
 * tone's icon (a spinner, for something under way).
 */
export function Note({
  tone = "info",
  icon,
  children,
  action,
}: {
  tone?: "info" | "warn" | "bad" | "ok";
  icon?: ReactNode;
  children: ReactNode;
  action?: ReactNode;
}) {
  const Icon =
    tone === "ok" ? CheckCircleIcon : tone === "info" ? InfoIcon : WarningIcon;
  return (
    <div
      className={cn("o-ws-note", `o-ws-note-${tone}`)}
      role={tone === "bad" ? "alert" : undefined}
    >
      {icon ?? <Icon aria-hidden />}
      <div className="o-ws-note-text">{children}</div>
      {action ? <div className="o-ws-note-action">{action}</div> : null}
    </div>
  );
}
