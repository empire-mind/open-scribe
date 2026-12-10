#!/usr/bin/env node
// Check pages against the design language's measurable rules, so a new screen
// can be checked without a full design pass.
//
//   node .agents/skills/design-pass/scripts/check.mjs \
//     --set .agents/skills/design-pass/scripts/sets/survey.mjs \
//     [--base http://scribe.localhost:3321] [--only name,name]
//     [--widths 390,1280] [--focus] [--theme dark] [--engine webkit]
//
// Takes the same shot sets as shoot.mjs. For each page and width it reports:
//   scroll   the page scrolls sideways                         (fail)
//   overflow something sticks out of its panel                (fail)
//   primary  more than one visible primary button in the view (fail)
//   edge     panel text off the shared edge (pad, or pad + 32) (fail)
//   shift    layout shift while data loads, CLS over 0.01     (warn; fail over 0.05)
//   focus    with --focus: a Tab stop with no visible ring    (fail)
// Exits 1 when anything fails.
import {
  findOverflow,
  focusState,
  offEdge,
  recordShifts,
  visiblePrimaries,
} from "./lib/measure.mjs";
import {
  DEFAULT_BASE,
  assertOnShot,
  checkSet,
  launch,
  loadSet,
  openShot,
  readArgs,
  settle,
  closeShot,
} from "./lib/session.mjs";

const args = readArgs();
const base = args.base ?? DEFAULT_BASE;
const widths = (args.widths ?? "390,1280").split(",").map(Number);
const only = args.only ? new Set(args.only.split(",")) : null;
const set = await loadSet(args.set);
// Every page stays on --base (lib/session.mjs, shotUrl).
checkSet(set, base);
const browser = await launch(args.engine);

let failed = 0;
let warned = 0;
try {
  for (const shot of set) {
    if (only && !only.has(shot.name)) continue;
    for (const width of shot.widths ?? widths) {
      const ctx = await browser.context({
        width,
        theme: args.theme ?? "dark",
        init: recordShifts,
      });
      const issues = [];
      let page;
      try {
        page = await openShot(ctx, shot, { base, width });
        if (!(await settle(page)))
          issues.push(["warn", "load", "skeletons still showing after 12s"]);
        await page.waitForTimeout(400);

        const shifts = await page.evaluate(() => window.__shifts ?? []);
        const cls = shifts.reduce((sum, s) => sum + s.value, 0);
        if (cls > 0.01) {
          const top = shifts
            .sort((a, b) => b.value - a.value)
            .slice(0, 2)
            .map(
              (s) =>
                `${s.value.toFixed(3)} at ${s.t}ms: ${s.sources.slice(0, 2).join(", ")}`,
            )
            .join("; ");
          issues.push([
            cls > 0.05 ? "fail" : "warn",
            "shift",
            `CLS ${cls.toFixed(3)} (${top})`,
          ]);
        }

        if (shot.run) await shot.run(page, { width });
        assertOnShot(page, shot, base);
        await page.waitForTimeout(250);

        for (const o of await page.evaluate(findOverflow))
          issues.push([
            "fail",
            o.in === "page scroll" ? "scroll" : "overflow",
            `${o.over}px past ${o.in}: ${o.el}`,
          ]);
        const primaries = await page.evaluate(visiblePrimaries);
        if (primaries.length > 1)
          issues.push([
            "fail",
            "primary",
            `${primaries.length}: ${primaries.join(" | ")}`,
          ]);
        for (const e of await page.evaluate(offEdge))
          issues.push(["fail", "edge", `${e.el} at ${e.x}px, want ${e.want}`]);

        if (args.focus) {
          const seen = new Set();
          for (let i = 0; i < 25; i++) {
            await page.keyboard.press("Tab");
            const f = await page.evaluate(focusState);
            if (!f || seen.has(f.el)) continue;
            seen.add(f.el);
            if (f.onScreen && !f.visible)
              issues.push(["fail", "focus", `no visible ring on ${f.el}`]);
          }
        }
      } catch (err) {
        issues.push(["fail", "error", err.message.split("\n")[0]]);
      }
      const label = `${shot.name}@${width}`;
      if (!issues.length) console.log(`ok    ${label}`);
      for (const [level, kind, text] of issues) {
        if (level === "fail") failed++;
        else warned++;
        console.log(`${level.padEnd(5)} ${label} ${kind}: ${text}`);
      }
      await closeShot(ctx, page, shot);
    }
  }
} finally {
  await browser.close();
}
console.log(`\n${failed} failed, ${warned} warnings`);
process.exit(failed ? 1 : 0);
