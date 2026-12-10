#!/usr/bin/env node
// Screenshot a set of app states at several widths and both themes.
//
//   node .agents/skills/design-pass/scripts/shoot.mjs \
//     --set .agents/skills/design-pass/scripts/sets/survey.mjs \
//     --out ~/.cache/scribe-design/r1 [--base http://scribe.localhost:3321]
//     [--only name,name] [--widths 1280,390] [--themes dark,light] [--scale 2]
//     [--prefix empty-] [--engine webkit]
//
// A set is a module whose default export is an array of shots:
//   { name, path, wait?: selector | ms, run?: async (page) => void,
//     full?: boolean, widths?: number[], themes?: string[], height?: number,
//     cookies?: { name: value }, headers?: { name: value }, base?: url }
import fs from "node:fs";
import path from "node:path";
import {
  DEFAULT_BASE,
  assertOnShot,
  checkSet,
  launch,
  loadSet,
  onShot,
  openShot,
  readArgs,
  settle,
  closeShot,
} from "./lib/session.mjs";

const args = readArgs();
const base = args.base ?? DEFAULT_BASE;
const out = path.resolve(args.out ?? "shots");
const widths = (args.widths ?? "1280,390").split(",").map(Number);
const themes = (args.themes ?? "dark,light").split(",");
const scale = Number(args.scale ?? 1);
const only = args.only ? new Set(args.only.split(",")) : null;

const set = await loadSet(args.set);
// Shot names and --prefix become file names in --out: letters, digits, dots,
// dashes and underscores only, so a set can't write outside it.
const names = set.map((shot) => shot.name);
if (args.prefix) names.push(args.prefix);
const unsafe = names.find(
  (name) =>
    typeof name !== "string" || !/^[\w.-]+$/.test(name) || name.includes(".."),
);
if (unsafe !== undefined) {
  console.error(`Unsafe shot name or --prefix: ${JSON.stringify(unsafe)}`);
  process.exit(1);
}
// Every page stays on --base (lib/session.mjs, shotUrl).
checkSet(set, base);
fs.mkdirSync(out, { recursive: true });

const failures = [];
const browser = await launch(args.engine);
try {
  for (const theme of themes) {
    for (const shot of set) {
      if (only && !only.has(shot.name)) continue;
      if (shot.themes && !shot.themes.includes(theme)) continue;
      for (const width of shot.widths ?? widths) {
        const ctx = await browser.context({ width, theme, scale });
        const file = path.join(
          out,
          `${args.prefix ?? ""}${shot.name}-${width}-${theme}.png`,
        );
        let page;
        try {
          page = await openShot(ctx, shot, { base, width });
          // Let first loads settle: a shot that still shows a skeleton is a
          // loading state, not the design.
          await settle(page);
          if (shot.run) await shot.run(page, { width, theme });
          assertOnShot(page, shot, base);
          await page.waitForTimeout(250);
          await page.screenshot({ path: file, fullPage: shot.full ?? false });
          process.stdout.write(`ok   ${path.basename(file)}\n`);
        } catch (err) {
          failures.push(
            `${shot.name}-${width}-${theme}: ${err.message.split("\n")[0]}`,
          );
          if (onShot(page, shot, base))
            await page.screenshot({ path: file }).catch(() => {});
          process.stdout.write(
            `FAIL ${path.basename(file)} ${err.message.split("\n")[0]}\n`,
          );
        }
        await closeShot(ctx, page, shot);
      }
    }
  }
} finally {
  await browser.close();
}
if (failures.length) {
  console.log(`\n${failures.length} failed:\n` + failures.join("\n"));
  process.exitCode = 1;
}
