import { beforeEach, describe, expect, it, vi } from "vitest";

// What /api/v1 says about Google Calendar when it can't be used: why, and
// who fixes it. The SDK is stubbed; `h.status` is the Gateway's answer.
const h = vi.hoisted(() => ({
  status: null as Record<string, unknown> | null,
  events: null as Response | null,
  refusal: null as Record<string, unknown> | null,
}));
vi.mock("cloudflare:workers", () => ({ env: {} }));
vi.mock("@every-app/sdk/server", () => {
  class ConfigurationError extends Error {}
  return {
    ConfigurationError,
    getEveryAppUser: async (request: Request) => {
      const role = request.headers.get("x-test-role");
      return role
        ? { id: "u", orgId: "acme", email: "u@acme.test", orgRole: role }
        : null;
    },
    isAdmin: (user: { orgRole: string }) =>
      user.orgRole === "owner" || user.orgRole === "admin",
    gatewayUrl: (_env: object, path = "") => `https://gateway.test${path}`,
    connectUrl: ({ returnTo }: { returnTo: string }) =>
      `https://gateway.test/connect/google-workspace?app=scribe&return=${encodeURIComponent(returnTo)}`,
    integrationStatus: async () => {
      if (!h.status) throw new ConfigurationError("no gateway");
      return h.status;
    },
    integrationFetch: () => async () => h.events,
    gatewayRefusal: async () => h.refusal,
  };
});

const { Route: upcoming } = await import("@/routes/api/v1/calendar.upcoming");
const { googleError, googleReason, refusalReason } = await import("./calendar");

async function get(role: "member" | "admin") {
  const handlers = (
    upcoming as unknown as {
      options: {
        server: { handlers: { GET: (ctx: unknown) => Promise<Response> } };
      };
    }
  ).options.server.handlers;
  const response = await handlers.GET({
    request: new Request("https://scribe.test/api/v1/calendar/upcoming", {
      headers: { "x-test-role": role },
    }),
    params: {},
  });
  return { status: response.status, body: (await response.json()) as any };
}

const ready = {
  requested: true,
  configured: true,
  connection: { ready: true },
  setup: null,
};

beforeEach(() => {
  h.status = null;
  h.events = null;
  h.refusal = null;
});

describe("GET /api/v1/calendar/upcoming, nothing to connect", () => {
  it("says the Gateway holds no Google client, with the Gateway's sentence", async () => {
    h.status = {
      requested: true,
      configured: false,
      connection: null,
      setup: "Google Workspace isn't set up on this Gateway.",
    };
    const member = await get("member");
    expect(member.status).toBe(409);
    // What a desktop build from before 2026-12 reads is unchanged.
    expect(member.body).toMatchObject({
      events: [],
      connected: false,
      connectUrl: null,
    });
    expect(member.body.calendar).toEqual({
      available: false,
      reason: "not_configured",
      setup: "Google Workspace isn't set up on this Gateway.",
      admin: false,
      providersUrl: null,
    });
    const admin = await get("admin");
    expect(admin.body.calendar).toMatchObject({
      admin: true,
      providersUrl: "https://gateway.test/admin/providers",
    });
  });

  it("tells a Scribe that doesn't list Google from a missing client", async () => {
    h.status = { requested: false, configured: false, connection: null };
    expect((await get("member")).body.calendar).toMatchObject({
      available: false,
      reason: "not_listed",
    });
  });

  it("says there is no Gateway in local dev", async () => {
    expect((await get("member")).body.calendar).toMatchObject({
      available: false,
      reason: "no_gateway",
    });
  });
});

describe("GET /api/v1/calendar/upcoming, connected but unreadable", () => {
  it("asks to reconnect when the Gateway holds no usable connection", async () => {
    h.status = ready;
    h.events = new Response("{}", { status: 409 });
    h.refusal = {
      code: "integration_not_connected",
      status: 409,
      message: "Connect Google Workspace again.",
      setup: null,
    };
    const { status, body } = await get("member");
    expect(status).toBe(502);
    expect(body).toMatchObject({
      error: "integration_not_connected",
      connected: true,
    });
    expect(body.problem.reason).toBe("reconnect");
    expect(body.problem.connectUrl).toContain("/connect/google-workspace");
    expect(body.problem.connectUrl).toContain(
      encodeURIComponent("https://scribe.test/mac/calendar-connected"),
    );
  });

  it("names the Calendar API being off in the Google project", async () => {
    h.status = ready;
    h.events = Response.json(
      {
        error: {
          code: 403,
          message:
            "Google Calendar API has not been used in project 1 before or it is disabled.",
          errors: [{ domain: "usageLimits", reason: "accessNotConfigured" }],
        },
      },
      { status: 403 },
    );
    const { body } = await get("admin");
    expect(body.error).toBe("google_error");
    expect(body.problem).toEqual({
      reason: "api_disabled",
      detail:
        "Google Calendar API has not been used in project 1 before or it is disabled.",
      connectUrl: null,
    });
  });
});

describe("reasons", () => {
  it("reads Google's refusals", () => {
    expect(googleReason(403, ["insufficientPermissions"])).toBe("scope");
    expect(googleReason(403, ["ACCESS_TOKEN_SCOPE_INSUFFICIENT"])).toBe(
      "scope",
    );
    expect(googleReason(403, ["SERVICE_DISABLED"])).toBe("api_disabled");
    expect(googleReason(401, [])).toBe("reconnect");
    expect(googleReason(403, ["rateLimitExceeded"])).toBe("unreachable");
    expect(googleReason(500, [])).toBe("unreachable");
  });

  it("reads the Gateway's refusals", () => {
    expect(refusalReason("integration_not_configured")).toBe("not_configured");
    expect(refusalReason("capability_not_requested")).toBe("not_listed");
    expect(refusalReason("integration_upstream_failed")).toBe("unreachable");
  });

  it("survives a body that isn't Google's", () => {
    expect(googleError(null)).toEqual({ reasons: [], message: null });
    expect(googleError({ error: "nope" })).toEqual({
      reasons: [],
      message: null,
    });
    expect(
      googleError({
        error: {
          message: " a\n b ",
          details: [{ reason: "SERVICE_DISABLED" }],
        },
      }),
    ).toEqual({ reasons: ["SERVICE_DISABLED"], message: "a b" });
  });
});
