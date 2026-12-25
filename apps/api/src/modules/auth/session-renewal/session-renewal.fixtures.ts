import type { Server } from "node:http";
import type { AddressInfo } from "node:net";

import { AUTH_COOKIE_NAME, MS_PER_SECOND, type UserSession } from "@weeklyreport/shared";
import cookieParser from "cookie-parser";
import express, { type Express, type RequestHandler } from "express";
import type { Redis } from "ioredis";
import jwt from "jsonwebtoken";
import { vi } from "vitest";

import type { PrismaService } from "../../../infrastructure/prisma/prisma.service.js";
import { createRateLimits } from "../../../infrastructure/throttler/rate-limit.middleware.js";
import { type AuditLogger, createAuditLogger } from "../../../lib/audit-logger.js";
import { resolveHumanSession } from "../../../lib/dev-auth-fence/human-session.js";
import type { AppLogger } from "../../../lib/logger/logger.js";
import { createFakeRedisCall } from "../../../test-utils/fake-redis-call.js";
import { SessionRevocationService } from "../../admin/index.js";
import { createAuthController } from "../auth.controller.js";
import { mountAuthRoutes } from "../auth.routes.js";
import { mountSessionRenewal } from "./session-renewal.routes.js";

export const FRONTEND_URL = "https://app.example.com";
const SESSION_SECRET = "session-renewal-test-secret-32-characters";
export const REPORT_ID = "22222222-2222-4222-8222-222222222222";
export const LIVE_SECTION_ID = "44444444-4444-4444-8444-444444444444";
export const LIVE_GROUP_ID = "55555555-5555-4555-8555-555555555555";
export const SID = "0b9f7f0e-6c1e-4b53-9a57-0f0a3c1d2e4f";

/** The fixture token stays valid ten minutes past issuance, past any renewal the test runs. */
const TOKEN_LIFETIME_SECONDS = 600;

const SERVICE_ENV = {
  NODE_ENV: "test",
  AUTH_DEV_MODE: "true",
  AUTH_JWT_SECRET: SESSION_SECRET,
  FRONTEND_URL,
} satisfies NodeJS.ProcessEnv;

export const leadSession: UserSession = {
  userId: "11111111-1111-4111-8111-111111111111",
  email: "lead@example.test",
  name: "Lead Person",
  role: "lead",
  activeReportId: REPORT_ID,
  activeReportSectionId: "33333333-3333-4333-8333-333333333333",
  reportingGroupId: "66666666-6666-4666-8666-666666666666",
};

export const nowInSeconds = (): number => Math.floor(Date.now() / MS_PER_SECOND);

/**
 * A signed token of a sign-in that is `age` seconds old, issued a moment ago. Its own end
 * ignores the end of the sign-in, so a refusal by the age of the sign-in shows by itself.
 */
export function tokenOfAge(age: number, claims: Record<string, unknown> = {}): string {
  const now = nowInSeconds();
  return jwt.sign(
    {
      ...leadSession,
      iat: now,
      exp: now + TOKEN_LIFETIME_SECONDS,
      auth_time: now - age,
      sid: SID,
      ...claims,
    },
    SESSION_SECRET,
    { algorithm: "HS256" },
  );
}

/** A token as it was issued before sign-ins had a time and an identifier. */
export function olderToken(): string {
  return jwt.sign({ ...leadSession }, SESSION_SECRET, { algorithm: "HS256", expiresIn: 3600 });
}

interface LiveUser {
  readonly isActive: boolean;
  readonly role: UserSession["role"];
  readonly reportingGroupId: string | null;
  readonly reportingGroup: { readonly name: string } | null;
  readonly authoredReportSections: readonly { readonly id: string }[];
  readonly viewerGroupAccess: readonly { readonly groupId: string }[];
}

const liveLead: LiveUser = {
  isActive: true,
  role: "lead",
  reportingGroupId: LIVE_GROUP_ID,
  reportingGroup: { name: "Live group" },
  authoredReportSections: [{ id: LIVE_SECTION_ID }],
  viewerGroupAccess: [],
};

type SetArguments = [value: string, unit: "EX", seconds: number, onlyNew?: "NX"];

/** The Redis commands of the revocation service over a map; `down` makes each one fail. */
function createFakeRedis() {
  const values = new Map<string, number>();
  const state = { down: false, revoked: false };
  const answer = <T>(read: () => T): Promise<T> =>
    state.down ? Promise.reject(new Error("connect ECONNREFUSED")) : Promise.resolve(read());
  return {
    state,
    values,
    client: {
      sismember: () => answer(() => (state.revoked ? 1 : 0)),
      exists: (key: string) => answer(() => (values.has(key) ? 1 : 0)),
      set: (key: string, ...[, , seconds, onlyNew]: SetArguments) =>
        answer(() => {
          if (onlyNew && values.has(key)) return null;
          values.set(key, seconds);
          return "OK";
        }),
    } as unknown as Redis,
  };
}

/** Answers with the live user; the sections only when the query asks for them, as Prisma does. */
function createFakePrisma(user: Partial<LiveUser> | null): PrismaService {
  const findUnique = ({ select }: { readonly select: Record<string, unknown> }) => {
    if (user === null) return Promise.resolve(null);
    const { authoredReportSections, ...row } = { ...liveLead, ...user };
    return Promise.resolve(
      "authoredReportSections" in select ? { ...row, authoredReportSections } : row,
    );
  };
  return {
    user: { findUnique, findFirst: () => Promise.resolve(null) },
    organization: {
      findUnique: () => Promise.resolve({ shortName: "TEST", fullName: "Test organization" }),
    },
    appSettings: { findUnique: () => Promise.resolve({ defaultTimezone: "Europe/Moscow" }) },
  } as unknown as PrismaService;
}

function createSpyLogger() {
  const logger = {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    child: (): AppLogger => logger,
  };
  return logger;
}

type Headers = Record<string, string>;

export interface AuthServer {
  readonly logger: ReturnType<typeof createSpyLogger>;
  readonly redis: ReturnType<typeof createFakeRedis>;
  /** The request our page sends; `headers` replace its Origin. */
  readonly renew: (token?: string, headers?: Headers) => Promise<Response>;
  /** A renewal with exactly these headers. */
  readonly renewWith: (token: string, headers: Headers) => Promise<Response>;
  readonly signOut: (token: string) => Promise<Response>;
  readonly openSignIn: () => Promise<Response>;
  readonly close: () => Promise<void>;
}

type Fakes = Pick<AuthServer, "logger" | "redis">;

interface AuthServices {
  readonly authController: ReturnType<typeof createAuthController>;
  readonly auditLogger: AuditLogger;
  readonly prisma: PrismaService;
  readonly sessionRevocation: SessionRevocationService;
}

function createAuthServices(
  user: Partial<LiveUser> | null,
  { redis, logger }: Fakes,
): AuthServices {
  const auditLogger = createAuditLogger(logger);
  const prisma = createFakePrisma(user);
  const sessionRevocation = new SessionRevocationService({ redis: redis.client, logger }, prisma);
  const authController = createAuthController(SERVICE_ENV);
  return { authController, auditLogger, prisma, sessionRevocation };
}

function mountRoutes(
  app: Express,
  { authController, auditLogger, prisma, sessionRevocation }: AuthServices,
  { authLimiter, renewLimiter }: Record<"authLimiter" | "renewLimiter", RequestHandler>,
): void {
  mountSessionRenewal(app, {
    authController,
    auditLogger,
    signInRevocation: sessionRevocation,
    resolveSession: (token, verifySessionToken) =>
      resolveHumanSession(token, { verifySessionToken, sessionRevocation, prisma }),
    renewLimiter,
    env: SERVICE_ENV,
  });
  app.use("/auth", authLimiter);
  mountAuthRoutes(app, undefined, {
    authController,
    auditLogger,
    prisma,
    signInRevocation: sessionRevocation,
    provisionLeadWorkspace: vi.fn(),
    reportSignInFailure: vi.fn(),
    env: SERVICE_ENV,
  });
}

async function createAuthApp(user: Partial<LiveUser> | null, fakes: Fakes): Promise<Express> {
  const services = createAuthServices(user, fakes);
  const rateLimits = await createRateLimits({
    logger: fakes.logger,
    isTest: false,
    redis: createFakeRedisCall() as unknown as Redis,
  });
  const app = express();
  app.use(cookieParser());
  mountRoutes(app, services, rateLimits);
  return app;
}

function listenOnLoopback(app: Express): Promise<Server> {
  return new Promise<Server>((resolve) => {
    const listening = app.listen(0, "127.0.0.1", () => {
      resolve(listening);
    });
  });
}

type Requests = Pick<AuthServer, "renew" | "renewWith" | "signOut" | "openSignIn">;

function createRequests(baseUrl: string): Requests {
  const post = (path: string, headers: Headers) =>
    fetch(`${baseUrl}${path}`, { method: "POST", headers, redirect: "manual" });
  const cookieOf = (token: string) => ({ cookie: `${AUTH_COOKIE_NAME}=${token}` });

  return {
    renew: (token?: string, headers: Headers = { origin: FRONTEND_URL }) =>
      post("/auth/renew", {
        "x-session-renew": "1",
        ...headers,
        ...(token === undefined ? {} : cookieOf(token)),
      }),
    renewWith: (token: string, headers: Headers) =>
      post("/auth/renew", { ...headers, ...cookieOf(token) }),
    signOut: (token: string) => post("/auth/logout", { origin: FRONTEND_URL, ...cookieOf(token) }),
    openSignIn: () => fetch(`${baseUrl}/auth/saml/login`, { redirect: "manual" }),
  };
}

function closeServer(server: Server): Promise<void> {
  return new Promise<void>((resolve) => {
    server.closeAllConnections();
    server.close(() => {
      resolve();
    });
  });
}

/** The real sign-in, sign-out and renewal routes over an in-memory user and Redis. */
export async function startAuthServer(user: Partial<LiveUser> | null = {}): Promise<AuthServer> {
  const redis = createFakeRedis();
  const logger = createSpyLogger();
  const app = await createAuthApp(user, { redis, logger });
  const server = await listenOnLoopback(app);
  const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  return {
    logger,
    redis,
    ...createRequests(baseUrl),
    close: () => closeServer(server),
  };
}
