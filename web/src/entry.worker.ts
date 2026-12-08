import tanstackEntry from "@tanstack/react-start/server-entry";
import { everyApp } from "@every-app/sdk/server";
import { consumePreps, type PrepMessage } from "./server/prep/run";
import { tools } from "./tools";

// everyApp() verifies the identity the Gateway sent before any request reaches
// the app (a request from anywhere else is a 401), and serves the tools.
const app = everyApp<Env>(async (request) => tanstackEntry.fetch(request), {
  tools,
});

export default {
  fetch: app.fetch,
  // The PREPS queue (everyapp.config.ts): meeting preps, written in the
  // background. Each names its owner on the calls it makes to the Gateway.
  async queue(batch: MessageBatch<PrepMessage>) {
    await consumePreps(batch);
  },
} satisfies ExportedHandler<Env, PrepMessage>;
