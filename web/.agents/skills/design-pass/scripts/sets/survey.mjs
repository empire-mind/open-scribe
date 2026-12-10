// Every page and state of Scribe's web app once. Needs `pnpm seed`, the extra
// rows (fixtures/extra.sql) and the calendar fixture (fixtures/calendar.patch)
// applied; see SKILL.md, step 0.
import {
  F,
  M,
  SHARE_TOKEN,
  SHARE_TABLE_TOKEN,
  as,
  cal,
  click,
  openDrawer,
} from "./lib.mjs";

const p = (name, path, extra = {}) => ({ name, path, ...extra });
const fresh = as();
const MAIN = [1800, 1280, 390];

export default [
  // Home: Coming up and the notes list, in every calendar state.
  p("home", cal("/", "ok"), { widths: MAIN }),
  p("home-later-days", cal("/", "ok"), {
    run: (page) => click(page, "[aria-label='Later days']"),
  }),
  p("home-calendar-empty", cal("/", "empty")),
  p("home-connect", cal("/", "connect")),
  p("home-reconnect", cal("/", "reconnect")),
  p("home-allow-mail", cal("/", "allow-mail")),
  p("home-calendar-error", cal("/", "error")),
  p("home-calendar-unavailable", cal("/", "unavailable")),
  p("home-new-note-toast", cal("/", "ok"), {
    run: async (page, ctx) => {
      // The Mac app link would leave the page: keep the click, drop the visit.
      await page.route("talk://**", (route) => route.abort());
      await page.evaluate(() =>
        document
          .querySelectorAll("a[href^='talk:'], a[href^='everyapp:']")
          .forEach((a) =>
            a.addEventListener("click", (e) => e.preventDefault()),
          ),
      );
      // New note sits at the top of the sidebar: in the drawer on phones.
      await openDrawer(page, ctx);
      await click(page, "text=New note");
    },
  }),
  ...(fresh
    ? [
        p("home-first-run", cal("/", "connect"), fresh),
        p("shared-empty", "/shared", fresh),
      ]
    : []),

  // The sidebar: phone drawer and the new-folder dialog.
  p("sidebar-drawer", cal("/", "ok"), {
    widths: [390],
    run: (page, ctx) => openDrawer(page, ctx),
  }),
  p("new-folder", cal("/", "ok"), {
    run: async (page, ctx) => {
      await openDrawer(page, ctx);
      await click(
        page,
        "[title='New folder in My notes']",
        "[aria-label='New folder in My notes']",
      );
    },
  }),

  // A meeting.
  p("meeting", `/meetings/${M.acme}`, { widths: MAIN }),
  p("meeting-transcript", `/meetings/${M.acme}`, {
    run: (page) => click(page, "role=radio[name='Transcript']"),
  }),
  p("meeting-share", `/meetings/${M.acme}`, {
    run: (page) => click(page, "Shared", "Share"),
  }),
  p("meeting-share-private", `/meetings/${M.priya}`, {
    run: (page) => click(page, "Share"),
  }),
  p("meeting-guests", `/meetings/${M.acme}`, {
    run: (page) =>
      click(page, "[aria-label$=' guests']"),
  }),
  p("meeting-folder-menu", `/meetings/${M.acme}`, {
    run: (page) => click(page, ".o-mtg-chip:has-text('Customer calls')"),
  }),
  p("meeting-template-menu", `/meetings/${M.acme}`, {
    // The chips: when, folder, template.
    run: (page) => click(page, ".o-mtg-bar .o-mtg-chip >> nth=2"),
  }),
  p("meeting-more-menu", `/meetings/${M.acme}`, {
    run: (page) => click(page, "[aria-label='More actions']"),
  }),
  p("meeting-delete", `/meetings/${M.acme}`, {
    run: async (page) => {
      await click(page, "[aria-label='More actions']");
      await click(page, "role=menuitem[name=/Delete/]");
    },
  }),
  p("meeting-share-turn-off", `/meetings/${M.acme}`, {
    run: async (page) => {
      await click(page, "Shared");
      await click(page, "Turn off");
    },
  }),
  p("meeting-recording", `/meetings/${M.live}`),
  p("meeting-writing", `/meetings/${M.writing}`),
  p("meeting-failed", `/meetings/${M.failed}`),
  p("meeting-teammate", `/meetings/${M.teammate}`),
  p("meeting-long", `/meetings/${M.long}`),
  p("meeting-table", `/meetings/${M.investor}`),
  p("meeting-prep", `/meetings/${M.acme}?design-prep=ready`, {
    run: (page) => click(page, "role=radio[name='Prep']"),
  }),
  p("meeting-cant-open", "/meetings/5eed0000-0000-4000-8000-0000000fffff"),

  // A meeting's prep (the fixture's ?design-prep= states), then the page's
  // refusals.
  p("prep", "/prep/design-soon?design-prep=ready", { widths: MAIN }),
  ...[
    "again",
    "first",
    "failed",
    "again-failed",
    "unavailable",
    "missing",
    "nothing",
    "not-connected",
    "no-guests",
    "google-error",
    "not-found",
  ].map((state) => p(`prep-${state}`, `/prep/design-soon?design-prep=${state}`)),

  // Folders.
  p("folder", `/folders/${F.customers}`, { widths: MAIN }),
  p("folder-private", `/folders/${F.oneOnOnes}`),
  p("folder-empty", `/folders/${F.empty}`),
  p("folder-long", `/folders/${F.long}`),
  p("folder-add-notes", `/folders/${F.oneOnOnes}`, {
    run: (page) => click(page, "Add notes"),
  }),
  p("folder-row-menu", `/folders/${F.customers}`, {
    run: (page) => click(page, "[aria-label='Acme Corp: renewal call actions']"),
  }),
  p("folder-template", `/folders/${F.customers}`, {
    run: (page) => click(page, "[data-slot=select-trigger]"),
  }),
  p("folder-menu", `/folders/${F.customers}`, {
    run: (page) => click(page, "[aria-label='Folder actions']"),
  }),
  p("folder-rename", `/folders/${F.customers}`, {
    run: async (page) => {
      await click(page, "[aria-label='Folder actions']");
      await click(page, "role=menuitem[name=/Rename/]");
    },
  }),
  p("folder-delete", `/folders/${F.customers}`, {
    run: async (page) => {
      await click(page, "[aria-label='Folder actions']");
      await click(page, "role=menuitem[name=/Delete/]");
    },
  }),

  // Shared with me, templates, settings.
  p("shared", "/shared"),
  p("templates", "/templates", { widths: MAIN }),
  p("templates-menu", "/templates", {
    run: (page) => click(page, "[aria-label='Investor update actions']"),
  }),
  p("templates-new", "/templates", {
    run: (page) => click(page, "New template"),
  }),
  p("templates-edit", "/templates", {
    run: async (page) => {
      await click(page, "[aria-label='Investor update actions']");
      await click(page, "role=menuitem[name=/Edit/]");
    },
  }),
  p("templates-delete", "/templates", {
    run: async (page) => {
      await click(page, "[aria-label='Investor update actions']");
      await click(page, "role=menuitem[name=/Delete/]");
    },
  }),
  p("settings", cal("/settings", "ok"), { widths: MAIN }),
  p("settings-connect", cal("/settings", "connect")),
  p("settings-unavailable", cal("/settings", "unavailable")),
  p("settings-template", cal("/settings", "ok"), {
    run: (page) => click(page, "[data-slot=select-trigger]"),
  }),

  // Outside the app: the public page, the Mac app's return page, a 404.
  // Signed in: under `pnpm dev` an anonymous reader gets no styles (the dev
  // server's CSS isn't a public asset), while the page is the same. Signed
  // out, against a build: public-anon.mjs (SKILL.md, step 0).
  p("public", `/s/${SHARE_TOKEN}`, { widths: MAIN }),
  p("public-table", `/s/${SHARE_TABLE_TOKEN}`),
  p("public-missing", "/s/nothing-here"),
  p("calendar-connected", "/mac/calendar-connected", {
    run: async (page) => {
      await page.waitForTimeout(300);
    },
  }),
  p("not-found", "/no-such-page"),
];
