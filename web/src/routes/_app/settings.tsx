import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { MonitorIcon, MoonIcon, SunIcon } from "@phosphor-icons/react";
import { toast } from "sonner";
import { btnClass, CopyButton, Seg } from "@/client/components/optic";
import { TemplateSelect } from "@/client/components/TemplateSelect";
import {
  Note,
  Row,
  Section,
  WorkspacePage,
} from "@/client/components/WorkspacePage";
import { type ThemePreference, useThemePreference } from "@talk/ui/lib/theme";
import { getAccount } from "@/serverFunctions/home";
import { listTemplates, setDefaultTemplate } from "@/serverFunctions/templates";

export const Route = createFileRoute("/_app/settings")({
  loader: async () => {
    const [account, templates] = await Promise.all([
      getAccount(),
      listTemplates(),
    ]);
    return { account, templates };
  },
  head: () => ({ meta: [{ title: "Settings · Scribe" }] }),
  component: Settings,
});

function Settings() {
  const { account, templates } = Route.useLoaderData();
  const router = useRouter();
  const { calendar } = account;

  return (
    <WorkspacePage title="Settings">
      <Section title="Account">
        <Row
          label={
            <>
              Signed in as <strong>{account.user.email}</strong> in{" "}
              {account.user.orgName}.
            </>
          }
        >
          <a className={btnClass("secondary", "sm")} href={account.launcher}>
            Manage it in Every App
          </a>
        </Row>
      </Section>

      <Section title="Google Calendar">
        <Row label="Shows your upcoming meetings, and lets the Mac app remind you to take notes.">
          {!calendar.available ? null : calendar.connected ? (
            <span className="o-ws-muted">Connected.</span>
          ) : (
            <a className={btnClass("primary", "sm")} href={calendar.connectUrl}>
              {calendar.reconnect ? "Reconnect" : "Connect"} Google Calendar
            </a>
          )}
        </Row>
        {calendar.available ? null : (
          <Note>Google isn't set up on this workspace's Gateway.</Note>
        )}
      </Section>

      <Section
        title="Mac app"
        description="The Mac app takes the notes: it sits in the menu bar, reminds you when a meeting starts, and transcribes it."
      >
        <Row
          label="In the Mac app, enter this address and choose Sign in with Every App:"
          description={
            <>
              Can't use that? Paste a Full access personal access token from{" "}
              <a href={account.tokensUrl} className="o-ws-link">
                Manage workspace → Tokens
              </a>{" "}
              instead.
            </>
          }
        >
          <div className="o-share-link o-mac-addr">
            <code>{account.appUrl}</code>
            <CopyButton
              value={account.appUrl}
              label="Copy address"
              iconOnly
              variant="quiet"
              successMessage="Address copied."
            />
          </div>
        </Row>
      </Section>

      <Section title="Notes">
        <Row
          label="Default template"
          description={
            <>
              The template new notes are written with, unless the meeting's
              folder has its own.{" "}
              <Link to="/templates" className="o-ws-link">
                Edit templates
              </Link>
            </>
          }
        >
          <TemplateSelect
            className="w-52"
            templates={templates.templates}
            value={templates.defaultTemplateId}
            onChange={async (templateId) => {
              if (!templateId) return;
              try {
                await setDefaultTemplate({ data: { templateId } });
                await router.invalidate();
                toast("Default template saved.");
              } catch {
                toast.error("Couldn't save the default.");
              }
            }}
          />
        </Row>
      </Section>

      <Section title="Appearance">
        <Row label="Theme">
          <ThemeSeg />
        </Row>
      </Section>
    </WorkspacePage>
  );
}

const THEME_OPTIONS: {
  value: ThemePreference;
  label: string;
  Icon: typeof SunIcon;
}[] = [
  { value: "system", label: "System", Icon: MonitorIcon },
  { value: "light", label: "Light", Icon: SunIcon },
  { value: "dark", label: "Dark", Icon: MoonIcon },
];

/** OpenSEO's theme switch: System, Light, Dark. */
function ThemeSeg() {
  const { themePreference, setThemePreference } = useThemePreference();
  return (
    <Seg
      label="Theme"
      value={themePreference}
      onChange={setThemePreference}
      options={THEME_OPTIONS.map(({ value, label, Icon }) => ({
        value,
        label: (
          <span className="o-ws-seg-opt">
            <Icon aria-hidden />
            {label}
          </span>
        ),
      }))}
    />
  );
}
