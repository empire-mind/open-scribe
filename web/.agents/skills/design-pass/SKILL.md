---
name: design-pass
description: Iterate on the design of one page, one flow or the whole Scribe web app with screenshots, measurements and an independent critic, until it looks professionally designed and matches Optic, OpenSEO's design system. Use when asked to improve how a page looks or feels, polish a flow, do a design pass or design review, fix "lazy" empty states, or check a UI change against the design language.
metadata:
  internal: true
---

# Design pass

Adapted from OpenSEO's skill of the same name (every-app/private-open-seo at
bc69d61b17e9894445cfccedd7fc14d402431b32); keep the scripts in step with it.

The loop is: shoot every state, look, measure, fix at the system level, shoot again, get an
independent critique, log it. Optic (`src/client/components/optic/README.md`) says what the parts
are and holds the rules; the vocabulary is OpenSEO's `docs/maintainers/design-language.md` (read it
in that repo at the SHA in the README). Read both before the first round.

Most rules are already in the components (`SectionMessage`, `DataGrid`, `Panel`, `GlassDialog`,
`WorkspacePage`/`Section`/`Row`, `StatusCard`, `AuthPageCard`) and the measurable ones are checked
by a script. For one new or changed screen, build it from those parts and run the check (step 3);
that is usually enough. Run the whole loop for an audit of a page, a flow or the app.

A pass has a **scope**: a page (`/meetings/$id`), a flow (connect the calendar → Coming up → take
notes) or the app. Name it, and name the one job a person comes to it for.

## 0. Run the app with made-up data

Never screenshot real recordings or calendar data. Everything below is invented.

1. `pnpm seed` (made-up meetings, folders, templates and a public link), then the design pass's
   extra rows, for the long-text and in-progress states:
   `pnpm exec everyapp db query --local --file .agents/skills/design-pass/fixtures/extra.sql`
2. The calendar and prep fixture: `git apply .agents/skills/design-pass/fixtures/calendar.patch`.
   It makes `?design-calendar=ok|empty|connect|reconnect|allow-mail|error|unavailable` answer with
   made-up events, and `?design-prep=ready|again|first|failed|again-failed|unavailable|missing|nothing|not-connected|no-guests|google-error|not-found`
   with a made-up meeting prep, so every Coming up and prep state can be shot without Google,
   Gmail or Context.dev. **Never commit it**: undo it with `git apply -R` when the pass is done.
3. `pnpm dev > ~/.cache/scribe-design/dev.log 2>&1` (http://scribe.localhost:3321). The first-run
   states need a second person: set `SCRIBE_DEV_LOG` to that log (or `SCRIBE_APP_PORT` to the
   "App port" it prints) and the sets mint one with `everyapp dev token`.

The survey shoots the public page signed in: under `pnpm dev` an anonymous reader gets no styles,
because the dev server serves CSS from `/src`, which isn't a public asset. A build serves it from
`/assets/**`, which the manifest's `publicAssets` lets through.

**The public page, signed out.** To see it as an outsider does, serve a build behind the dev
Gateway, which applies the real public-route and public-asset policy:

1. `pnpm exec vite build --mode development` (the same `/assets` files as a production build).
2. For this run only (never commit it), add `dev: "vite preview --port $PORT --strictPort --host 127.0.0.1"`
   to `everyapp.config.ts`.
3. Run `pnpm exec everyapp dev --port 3321 --skip-migrations`.
4. Shoot `scripts/sets/public-anon.mjs`, which sets the dev Gateway's anonymous cookie.
5. Revert `everyapp.config.ts`, and stop that server before `pnpm dev`.

## 1. List the states, then write a shot set

Draw the state matrix for the scope: first visit, setup (calendar not connected, not set up),
loading, error, populated (typical, long titles, one row, many), open menus, popovers and dialogs.
Then put them in `.agents/skills/design-pass/scripts/sets/<scope>.mjs`:

```js
import { M, click } from "./lib.mjs";
export default [
  { name: "meeting-share", path: `/meetings/${M.acme}`,
    run: (page) => click(page, "Shared", "Share") },
];
```

`survey.mjs` shoots every page and state once; `lib.mjs` has the seeded ids (`M`, `F`), the
calendar fixture (`cal(path, state)`), a fresh identity (`as()`) and `click`/`openDrawer`. Extend a
set rather than shooting by hand, so the next round repeats it.

## 2. Shoot, sheet, look

```bash
node .agents/skills/design-pass/scripts/shoot.mjs --set .agents/skills/design-pass/scripts/sets/survey.mjs \
  --out ~/.cache/scribe-design/<round>   # 1280 and 390, dark and light by default
node .agents/skills/design-pass/scripts/sheet.mjs --dir ~/.cache/scribe-design/<round> --match "1280-dark" --cols 3 --out sheet.png
node .agents/skills/design-pass/scripts/sheet.mjs --before r0 --after r3 --match "home-1280-dark" --out pair.png
```

Phone widths shoot as a touch phone (coarse pointer), so touch-only rules show; `--engine webkit`
shoots Safari. Look at the sheet for consistency between pages, then open single shots at full
size for detail.

## 3. Critique in the design language's words

One finding per problem: the files, what is wrong **measured** (px, contrast, count), the
principle it breaks, and the fix. Run the check first; it measures what a screenshot can't prove
(sideways scroll, overflow past a panel, more than one primary, text off the shared edge, layout
shift while loading, Tab stops without a ring) and exits non-zero on a failure:

```bash
node .agents/skills/design-pass/scripts/check.mjs --set .agents/skills/design-pass/scripts/sets/survey.mjs --focus \
  [--widths 390,1280] [--only name] [--engine webkit]
```

Then measure what it doesn't cover instead of eyeballing:

```bash
node .agents/skills/design-pass/scripts/probe.mjs --url <url> --width 390 --overflow          # anything past its panel
node .agents/skills/design-pass/scripts/probe.mjs --url <url> --eval "<js returning JSON>"      # x offsets, sizes, styles
node .agents/skills/design-pass/scripts/zoom.mjs --url <url> --selector ".o-panel" --out z.png  # 3x crop for 1–2px detail
node .agents/skills/design-pass/scripts/zoom.mjs ... --css ".x{gap:8px}" --out b.png            # quick A/B before editing
node .agents/skills/design-pass/scripts/film.mjs --url <url> --every 100 --for 3000 --out film   # frames while it loads
```

Check every round, both themes:

- **One primary action** per view. Squint: the single solid accent button is the next step
  (Start now on the meeting about to begin, Connect Google Calendar, Add notes).
- **No badge for the normal state.** A done meeting says nothing; Recording, Writing notes and
  Notes failed do.
- **States are designed.** Empty sections use the compact `SectionMessage`; never the centred
  icon tile + bold line + grey line + button.
- **Destructive actions** sit behind a ⋯ menu and a confirmation that names the thing.
- **Flat panels, frosted floats, flush heads.** Panels are flat (in dark they lift: a lit top
  edge and a soft shadow). What floats (menus, popovers, selects, dialogs, toasts, the phone
  drawer) is frosted: one blur and one tint with a lit rim; nothing refracts. The title names the
  view in its sidebar row's words. The title, breadcrumb, actions and view tabs sit flush with the
  panels' outer edges (OpenSEO #1471), and text inside a panel starts on its pad, at 1280 and 390.
- **Phones**: nothing past its panel (`--overflow`), titles get the room, long labels truncate.
- **Nothing moves when data lands** (`check.mjs` reports layout shift; `film.mjs` shows how).
- **Copy**: labels say where they go, no text that refers to something not on screen. Copy changes
  are product decisions: make them, and list them for the owner to approve.

## 4. Fix at the lowest level that fixes every instance

Order: an Optic token, then a shared component, then `src/styles/scribe.css`, then the page. The
copied Optic files (`src/styles/optic.css`, `src/styles/optic/`, `src/client/components/optic/`)
stay as OpenSEO has them, so they can be updated from it; Scribe's own rules go in `scribe.css`.
Typecheck while editing (`pnpm exec tsc --noEmit -p .`).

Gotchas met before:

- A flex child that should shrink needs `min-width: 0` on every level, down to the text that
  truncates.
- On phones the sidebar is a drawer: open it (`openDrawer`) before shooting what's in it, New
  note included.
- Row actions fade in on hover; on a touch phone they show. Playwright can click them either way.
- `has-text` matches part of a label ("Customer call" matches "Customer calls"): pick by position
  or a stricter selector.
- A shot set's `run` is called with more than the page; wrap helpers (`(page) => fn(page)`) so an
  extra argument doesn't land in a parameter with a default.

## 5. Reshoot, compare, repeat

Shoot the same set into the next round's folder, build before/after pairs, and look again. A round
ends when the shots show nothing a careful designer would flag at 1280 and 390 in both themes.

## 6. Get an independent critic

After a round that changed a lot, start a fresh agent (not one that saw your reasoning) with only:
Optic's README, the round's shot folder, the previous critique, and the log's last round. Ask for
a table of the previous findings (fixed / partly / not fixed with evidence), at most 15 new ranked
findings with measurements and fixes, and up to five things to keep. It writes
`critique/r<N>.md` and edits no code.

## 7. Log every round

Append to the pass's log (`~/.cache/scribe-design/LOG.md`): per round, what changed, the principle
behind it, and the commit.

## 8. Hand over

- A draft PR, never merged without the design owner's sign-off. The body lists, per page, what
  changed for users, and the copy changes to approve.
- A review page: before beside after at 1280 dark (and 390 where the phone changed), at most three
  bullets each, then what was not checked.
- `git apply -R` the calendar patch; typecheck, `pnpm knip`, `pnpm format:check`, and one scoped
  test run for files with tests.
