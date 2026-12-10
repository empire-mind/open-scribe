// The public page as an outsider sees it: signed out, against a build. Under
// `pnpm dev` the CSS is served from /src (not a public asset), so an anonymous
// reader gets no styles; a build serves it from /assets/**, which the manifest's
// publicAssets lets through. See SKILL.md, "The public page, signed out".
import { SHARE_TABLE_TOKEN, SHARE_TOKEN } from "./lib.mjs";

// The dev Gateway's way to be nobody: no session, public routes only.
const anon = { everyapp_dev_anon: "1" };

export default [
  { name: "public-anon", path: `/s/${SHARE_TOKEN}`, cookies: anon },
  { name: "public-table-anon", path: `/s/${SHARE_TABLE_TOKEN}`, cookies: anon },
  { name: "public-missing-anon", path: "/s/nothing-here", cookies: anon },
];
