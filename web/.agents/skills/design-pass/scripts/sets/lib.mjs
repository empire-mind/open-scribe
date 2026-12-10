// Helpers the shot sets share: the seeded ids (`pnpm seed`, plus the design
// pass's extra rows in fixtures/extra.sql), the calendar fixture's cookie
// (fixtures/calendar.patch) and other identities for first-run states.
import { execFileSync } from "node:child_process";
import fs from "node:fs";

/** Seeded rows: `pnpm seed` numbers them in order; 99xx are fixtures/extra.sql. */
const seed = (n) => `5eed0000-0000-4000-8000-${String(n).padStart(12, "0")}`;
export const M = {
  live: seed(7), // recording, team, shared folder Product
  acme: seed(12), // done, team, public link, Customer calls
  priya: seed(21), // done, private, 1:1s
  teammate: seed(29), // a teammate's meeting shared with the team
  interview: seed(35), // edited notes
  investor: seed(42), // a table in the notes
  globex: seed(49),
  failed: seed(54), // notes failed, no calendar event
  tom: seed(57),
  long: seed(9910), // a very long title and guest list
  writing: seed(9911), // the notes are being written
};
export const F = {
  oneOnOnes: seed(3),
  customers: seed(4),
  product: seed(5),
  hiring: seed(6),
  empty: seed(9901),
  long: seed(9902),
};
export const SHARE_TOKEN = `5eed${"x".repeat(39)}`;
/** The investor update's public link (fixtures/extra.sql): a table in the notes. */
export const SHARE_TABLE_TOKEN = `5eed${"y".repeat(39)}`;

/**
 * A path whose calendar is the fixture's: ok | empty | connect | reconnect | allow-mail |
 * error | unavailable. (The gateway-lite drops unknown cookies, so the state
 * rides on the address.)
 */
export const cal = (path, state) =>
  `${path}${path.includes("?") ? "&" : "?"}design-calendar=${state}`;

/**
 * Someone else: a new person in a new workspace (first-run states). The
 * gateway-lite replaces identities, so this goes to the app's own port, which
 * `everyapp dev` prints as "App port" (SCRIBE_APP_PORT, or read from the dev
 * log at SCRIBE_DEV_LOG).
 */
export function as({
  user = "fresh@example.com",
  org = "design-fresh-org",
} = {}) {
  let port = process.env.SCRIBE_APP_PORT;
  if (!port && process.env.SCRIBE_DEV_LOG) {
    const log = fs.readFileSync(process.env.SCRIBE_DEV_LOG, "utf8");
    port = /App port\s+http:\/\/127\.0\.0\.1:(\d+)/.exec(log)?.[1];
  }
  if (!port) return null;
  const token = execFileSync(
    "pnpm",
    [
      "exec",
      "everyapp",
      "dev",
      "token",
      "--user",
      user,
      "--org",
      org,
      "--ttl",
      "12h",
    ],
    { encoding: "utf8" },
  ).trim();
  return {
    base: `http://127.0.0.1:${port}`,
    headers: { "x-everyapp-identity": token },
  };
}

/** Click the first element matching any of the selectors or texts given. */
export async function click(page, ...targets) {
  for (const t of targets) {
    const loc =
      t.startsWith("text=") || t.startsWith("role=") || /[.#[\]>:]/.test(t)
        ? page.locator(t)
        : page.getByRole("button", { name: t });
    if (
      await loc
        .first()
        .isVisible()
        .catch(() => false)
    ) {
      await loc.first().click();
      await page.waitForTimeout(400);
      return;
    }
  }
  throw new Error(`nothing to click: ${targets.join(" | ")}`);
}

/** On phones the sidebar is a drawer: open it first. */
export async function openDrawer(page, { width }) {
  if (width < 768) await click(page, "Toggle sidebar");
}
