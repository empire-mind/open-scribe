// What shoot.mjs and check.mjs share: reading flags, and opening one shot of a
// set at one width and theme in a browser that behaves like the real device.
import { chromium, devices, webkit } from "@playwright/test";
import path from "node:path";
import { pathToFileURL } from "node:url";

/** `--name value` flags; a flag with no value is "1". */
export function readArgs(argv = process.argv.slice(2)) {
  return Object.fromEntries(
    argv.reduce((acc, a, i, all) => {
      if (a.startsWith("--"))
        acc.push([
          a.slice(2),
          all[i + 1]?.startsWith("--") ? "1" : (all[i + 1] ?? "1"),
        ]);
      return acc;
    }, []),
  );
}

/** `pnpm dev --port 3321` serves the app here (the first Host label picks it). */
export const DEFAULT_BASE = "http://scribe.localhost:3321";

export const SKELETONS =
  ".o-skeleton, .o-skel, .o-ghost, .animate-pulse, [data-slot=skeleton], [aria-busy=true]";

export async function loadSet(file) {
  return (await import(pathToFileURL(path.resolve(file)).href)).default;
}

/**
 * The browser. `--engine webkit` renders phone widths in WebKit with an
 * iPhone profile (Safari's touch, safe areas and text sizing); desktop widths
 * stay in Chromium. One context per device and theme, kept for the run, so
 * the dev server's modules come from the cache after the first page.
 */
export async function launch(engine = "chromium") {
  const desk = await chromium.launch();
  const phone = engine === "webkit" ? await webkit.launch() : desk;
  const contexts = new Map();
  return {
    async context({ width, theme, scale = 1, init }) {
      const isPhone = width < 600;
      const key = `${isPhone}-${theme}-${scale}`;
      if (contexts.has(key)) return contexts.get(key);
      const iphone = isPhone && engine === "webkit";
      const ctx = await (isPhone ? phone : desk).newContext({
        ...(iphone ? devices["iPhone 15"] : {}),
        colorScheme: theme,
        deviceScaleFactor: scale,
        viewport: { width, height: isPhone ? 844 : 860 },
        // Phone widths render as a phone: touch, coarse pointer, a mobile
        // viewport, so touch-only rules (16px inputs, 44px hit areas) show.
        isMobile: isPhone,
        hasTouch: isPhone,
        reducedMotion: "reduce",
      });
      if (init) await ctx.addInitScript(init);
      contexts.set(key, ctx);
      return ctx;
    },
    async close() {
      for (const ctx of contexts.values()) await ctx.close();
      await desk.close();
      if (phone !== desk) await phone.close();
    },
  };
}

/** Close a shot's page and drop the cookies it set on the shared context. */
export async function closeShot(ctx, page, shot) {
  await page?.close();
  if (shot.cookies) await ctx.clearCookies();
}

/**
 * Where a shot opens. Every page stays on --base, or on a shot's own `base`
 * when that is this machine (the app's port, for another identity): the path
 * starts with "/" and resolves to that origin, so a set can't point the
 * browser at another site.
 */
export function shotUrl(shot, base) {
  const origin = shot.base ?? base;
  const local =
    !shot.base ||
    /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(String(shot.base));
  const url =
    local && typeof shot.path === "string" && shot.path.startsWith("/")
      ? new URL(origin + shot.path)
      : null;
  if (url?.origin !== new URL(origin).origin)
    throw new Error(`Shot path leaves ${origin}: ${JSON.stringify(shot.path)}`);
  return url.href;
}

/** Every shot's address, checked before a browser opens. */
export function checkSet(set, base) {
  try {
    for (const shot of set) shotUrl(shot, base);
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}

/** The page is still on its shot's origin (after redirects, after `run`). */
export function onShot(page, shot, base) {
  if (!page) return false;
  return new URL(page.url()).origin === new URL(shot.base ?? base).origin;
}
export function assertOnShot(page, shot, base) {
  if (!onShot(page, shot, base))
    throw new Error(`Left ${shot.base ?? base} for ${page?.url()}`);
}

/**
 * Open a shot: cookies and headers for its context (a calendar fixture, an
 * anonymous reader, another identity), then the page, then wait for it to
 * settle. Returns the page with `shot.run` not yet called.
 */
export async function openShot(ctx, shot, { base, width, height }) {
  const origin = shot.base ?? base;
  if (shot.cookies)
    await ctx.addCookies(
      Object.entries(shot.cookies).map(([name, value]) => ({
        name,
        value: String(value),
        url: origin,
      })),
    );
  const page = await ctx.newPage();
  if (shot.headers) await page.setExtraHTTPHeaders(shot.headers);
  await page.setViewportSize({
    width,
    height: width < 600 ? 844 : (shot.height ?? height ?? 860),
  });
  await page.goto(shotUrl(shot, base), {
    waitUntil: "networkidle",
    timeout: 45000,
  });
  assertOnShot(page, shot, base);
  if (typeof shot.wait === "string")
    await page.waitForSelector(shot.wait, { timeout: 15000 });
  else await page.waitForTimeout(shot.wait ?? 600);
  return page;
}

/** Wait (up to 12s) until no skeleton shows. False when one still does. */
export async function settle(page) {
  return page
    .waitForFunction((s) => !document.querySelector(s), SKELETONS, {
      timeout: 12000,
    })
    .then(
      () => true,
      () => false,
    );
}
