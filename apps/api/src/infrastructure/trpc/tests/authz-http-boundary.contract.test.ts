import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import type { Server } from "node:http";
import { join } from "node:path";

import type { INestApplication } from "@nestjs/common";
import { type UserSession } from "@weeklyreport/shared";
import cookieParser from "cookie-parser";
import express, { type RequestHandler } from "express";
import superjson from "superjson";
import { afterEach, describe, expect, it, vi } from "vitest";

import { mountApiIngress } from "../../../bootstrap/api-ingress.js";
import type { AppLogger } from "../../../lib/logger/logger.js";
import { SessionRevocationService } from "../../../modules/admin/index.js";
import { createAuthController } from "../../../modules/auth/index.js";
import type { EnvConfig } from "../../config/env.schema.js";
import { CorrelationIdMiddleware } from "../../middleware/correlation-id.middleware.js";
import { PrismaService } from "../../prisma/prisma.service.js";
import { headProcedure, router } from "../trpc/trpc.middleware.js";
import type { AppRouter } from "../trpc/trpc.router.js";
import { clearOrgCache } from "../trpc-2/trpc.session-hydration.js";

// Locks the authorization contract at the real HTTP boundary, the seam a
// refreshed @trpc/server must not shift: the mounted express adapter runs the
// production middleware chain end to end, so a guest gets 401/UNAUTHORIZED,
// an authenticated user without the role gets 403/FORBIDDEN, and that denial
// is written to the audit — proven over HTTP, not only client-side.
const REQUEST_TIMEOUT_MS = 2000;
const LEAD_USER_ID = "33333333-3333-4333-8333-333333333333";
const HEAD_USER_ID = "44444444-4444-4444-8444-444444444444";
const AUTH_JWT_SECRET = "authz-boundary-session-secret-32-characters";

const leadSession: UserSession = {
  userId: LEAD_USER_ID,
  email: "lead@authz-boundary.test",
  name: "Lead Without Head Role",
  role: "lead",
  activeReportId: null,
  activeReportSectionId: null,
};
const headSession: UserSession = {
  userId: HEAD_USER_ID,
  email: "head@authz-boundary.test",
  name: "Head User",
  role: "head",
  activeReportId: null,
  activeReportSectionId: null,
};

const roots = new Set<string>();
const servers = new Set<Server>();

interface Captured {
  level: "info" | "warn" | "error" | "debug";
  message: string;
  context?: Record<string, unknown>;
}

// One in-memory sink for request logging and audit envelopes alike (audit is
// emitted as logger.warn("audit", payload) by createAuditLogger).
function makeCapturingLogger(): { logger: AppLogger; entries: Captured[] } {
  const entries: Captured[] = [];
  const push =
    (level: Captured["level"]) => (message: string, context?: Record<string, unknown>) => {
      entries.push({
        level,
        message,
        ...(context === undefined ? {} : { context }),
      });
    };
  const logger: AppLogger = {
    debug: push("debug"),
    info: push("info"),
    warn: push("warn"),
    error: push("error"),
    child() {
      return logger;
    },
  };
  return { logger, entries };
}

function makeFixture() {
  const root = mkdtempSync(join(process.cwd(), ".authz-http-"));
  roots.add(root);
  // Role comes from the database on every request (jwt-session-integrity),
  // so the mock branches on the user id, never on the cookie claim.
  const findUser = vi.fn(({ where }: { where: { id: string } }) =>
    Promise.resolve({
      isActive: true,
      role: where.id === LEAD_USER_ID ? "lead" : "head",
      reportingGroupId: null,
      reportingGroup: null,
    }),
  );
  const prisma = {
    user: { findUnique: findUser },
    organization: {
      findUnique: vi.fn(() => Promise.resolve({ shortName: "TEST", fullName: "Boundary org" })),
    },
    appSettings: {
      findUnique: vi.fn(() => Promise.resolve({ defaultTimezone: "Europe/Moscow" })),
    },
  } as unknown as PrismaService;
  const sessionRevocation = { isRevoked: vi.fn(() => Promise.resolve(false)) };
  const nestApp = {
    get: (token: unknown) => {
      if (token === PrismaService) return prisma;
      if (token === SessionRevocationService) return sessionRevocation;
      throw new Error("Unexpected authz boundary fixture dependency");
    },
  } as unknown as INestApplication;
  const { logger, entries } = makeCapturingLogger();
  const env = {
    NODE_ENV: "test",
    AUTH_DEV_MODE: false,
    AUTH_DEV_MODE_ALLOW_TEST: "false",
    AUTH_JWT_SECRET,
    PDF_OUTPUT_DIR: root,
    PRODUCT_FEEDBACK_ENABLED: false,
  } as EnvConfig;
  const app = express();
  app.disable("x-powered-by");
  app.use(cookieParser());
  const correlation = new CorrelationIdMiddleware({ set: vi.fn() });
  app.use((req, res, next) => {
    correlation.use(req, res, next);
  });
  // Express fixes the (req, res, next) middleware shape; req and res stay as placeholders.
  const passThrough: RequestHandler = (_req, _res, next) => {
    next();
  };
  mountApiIngress({
    app: nestApp,
    expressApp: app,
    env,
    logger,
    prisma,
    appRouter: router({
      headOnly: headProcedure.query(() => "head-ok"),
    }) as unknown as AppRouter,
    trpcLimiter: passThrough,
    vitalsLimiter: passThrough,
    feedbackLimiter: passThrough,
  });
  const issueCookie = (session: UserSession): string => {
    const cookie = createAuthController(env)
      .issueSessionCookie(session)
      .setCookieHeader.split(";", 1)[0];
    if (!cookie) throw new Error("Authz boundary fixture did not issue a session cookie");
    return cookie;
  };
  return {
    app,
    entries,
    leadCookie: issueCookie(leadSession),
    headCookie: issueCookie(headSession),
  };
}

interface Fixture {
  app: express.Express;
  entries: Captured[];
  leadCookie: string;
  headCookie: string;
}

// Real loopback HTTP against the fixture's mounted ingress; the caller's
// fixture keeps the logged entries for the audit assertions.
async function requestHeadOnly(
  fixture: Fixture,
  cookie?: string,
): Promise<{ status: number; body: unknown }> {
  const server = fixture.app.listen(0, "127.0.0.1");
  servers.add(server);
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") {
    throw new Error("Authz boundary fixture has no loopback port");
  }
  const response = await fetch(`http://127.0.0.1:${String(address.port)}/trpc/headOnly`, {
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    ...(cookie ? { headers: { cookie } } : {}),
  });
  const status = response.status;
  const body: unknown = JSON.parse(await response.text());
  return { status, body };
}

function auditEnvelopes(entries: readonly Captured[]): Captured[] {
  return entries.filter((entry) => entry.message === "audit");
}

afterEach(async () => {
  try {
    for (const server of servers) {
      server.closeAllConnections();
      await new Promise<void>((resolve, reject) =>
        server.close((error) => {
          if (error) reject(error);
          else resolve();
        }),
      );
    }
  } finally {
    servers.clear();
    for (const root of roots) rmSync(root, { recursive: true, force: true });
    roots.clear();
    clearOrgCache();
  }
});

describe("mounted tRPC authorization contract over HTTP", () => {
  it("gives a guest 401/UNAUTHORIZED without writing any audit envelope", async () => {
    const fixture = makeFixture();
    const { status, body } = await requestHeadOnly(fixture);

    expect(status).toBe(401);
    expect(body).toMatchObject({
      error: { json: { data: { code: "UNAUTHORIZED", httpStatus: 401 } } },
    });
    // Unauthenticated attempts belong to request logging, not role audit —
    // only authenticated FORBIDDEN denials emit role-denied envelopes.
    expect(auditEnvelopes(fixture.entries)).toHaveLength(0);
  });

  it("denies an authenticated user without the role with 403/FORBIDDEN", async () => {
    const fixture = makeFixture();
    const { status, body } = await requestHeadOnly(fixture, fixture.leadCookie);

    expect(status).toBe(403);
    expect(body).toMatchObject({
      error: { json: { data: { code: "FORBIDDEN", httpStatus: 403 } } },
    });
  });

  it("writes the wrong-role denial to the audit exactly once", async () => {
    const fixture = makeFixture();
    await requestHeadOnly(fixture, fixture.leadCookie);

    const audits = auditEnvelopes(fixture.entries);
    expect(audits).toHaveLength(1);
    expect(audits[0]?.level).toBe("warn");
    expect(audits[0]?.context).toMatchObject({
      event: "role-denied",
      userId: LEAD_USER_ID,
      role: "lead",
      attemptedRole: ["head", "admin"],
      ip: "127.0.0.1",
    });
  });

  it("serves the role-holding user, proving the denials above are role-driven", async () => {
    const fixture = makeFixture();
    const { status, body } = await requestHeadOnly(fixture, fixture.headCookie);

    expect(status).toBe(200);
    const envelope = body as { result: { data: Parameters<typeof superjson.deserialize>[0] } };
    expect(superjson.deserialize(envelope.result.data)).toBe("head-ok");
    expect(auditEnvelopes(fixture.entries)).toHaveLength(0);
  });
});
