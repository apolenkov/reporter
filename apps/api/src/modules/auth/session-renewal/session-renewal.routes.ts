import {
  AUTH_COOKIE_NAME,
  MS_PER_SECOND,
  omitProperties,
  type UserSession,
} from "@weeklyreport/shared";
import type { Express, Request, RequestHandler, Response } from "express";

import { RATE_LIMIT_PERSON } from "../../../infrastructure/throttler/rate-limit.middleware.js";
import { UNKNOWN_CLIENT_IP } from "../../../lib/actor-sentinels.js";
import type { AuditLogger } from "../../../lib/audit-logger.js";
import { requireEnv } from "../../../lib/dev-auth-fence/env.js";
import { readRequestCookie } from "../../../lib/logger/request-boundary.js";
import type { SessionRevocationService } from "../../admin/index.js";
import type { createAuthController } from "../auth.controller.js";
import { deriveLogoutOrigins } from "../auth.routes.js";
import {
  continueSignIn,
  type PresentedSignIn,
  secondsLeftOfSignIn,
  type SessionLifetime,
  signInEndsAt,
} from "./session-token.js";

const RENEW_ROUTE = "/auth/renew";
// A plain form or link cannot send it, so another site needs a CORS permission it does not have.
const RENEW_HEADER = "x-session-renew";
const RENEW_HEADER_VALUE = "1";

const HTTP = { unauthorized: 401, forbidden: 403, serviceUnavailable: 503 } as const;

type AuthController = ReturnType<typeof createAuthController>;
type VerifySessionToken = AuthController["verifySessionToken"];

interface SessionRenewalDeps {
  readonly authController: AuthController;
  readonly auditLogger: Pick<AuditLogger, "sessionRenewed">;
  readonly signInRevocation: Pick<SessionRevocationService, "isSignInEnded" | "claimSingleRenewal">;
  // The gate of every request: signature, deactivation, live role and group.
  readonly resolveSession: (
    token: string,
    verifySessionToken: VerifySessionToken,
  ) => Promise<UserSession | null>;
  readonly renewLimiter: RequestHandler;
  readonly env: NodeJS.ProcessEnv;
}

function refuseForeignPages(allowedOrigins: ReadonlySet<string>): RequestHandler {
  return (req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    const { origin } = req.headers;
    // Some corporate proxies cut Origin; the browser's own mark then stands in for it.
    const isOwnPage =
      origin === undefined
        ? req.get("sec-fetch-site") === "same-origin"
        : allowedOrigins.has(origin);
    if (!isOwnPage || req.get(RENEW_HEADER) !== RENEW_HEADER_VALUE) {
      res.status(HTTP.forbidden).json({ error: "Forbidden" });
      return;
    }
    next();
  };
}

// People behind one office address must not share a limit.
function nameThePersonForTheLimiter({ authController }: SessionRenewalDeps): RequestHandler {
  return (req, res, next) => {
    const token = readRequestCookie(req, AUTH_COOKIE_NAME);
    try {
      if (token) {
        const { userId } = authController.verifySessionToken(token);
        Object.assign(res.locals, { [RATE_LIMIT_PERSON]: userId });
      }
    } catch {
      // Without a valid token the request is counted by its address.
    }
    next();
  };
}

// Without the section of the old token the gate reads the person's own one from the database.
function verifyWithoutSection({ authController }: SessionRenewalDeps): VerifySessionToken {
  return (token) =>
    omitProperties(authController.verifySessionToken(token), ["activeReportSectionId"]);
}

function mayRenew(
  signIn: PresentedSignIn,
  { signInRevocation }: SessionRenewalDeps,
): Promise<boolean> {
  return signIn.singleRenewal
    ? signInRevocation.claimSingleRenewal(signIn.sid, secondsLeftOfSignIn(signIn))
    : signInRevocation.isSignInEnded(signIn.sid).then((ended) => !ended);
}

function refuse(res: Response, status: number, error: string): void {
  res.status(status).json({ error });
}

const endsOf = (signIn: SessionLifetime["signIn"], sessionEndsAt: number) => ({
  sessionEndsAt: sessionEndsAt * MS_PER_SECOND,
  signInEndsAt: signInEndsAt(signIn) * MS_PER_SECOND,
});

interface RenewableSignIn {
  readonly signIn: PresentedSignIn;
  readonly lifetime: SessionLifetime;
  readonly session: UserSession;
}

async function readRenewableSignIn(
  req: Request,
  deps: SessionRenewalDeps,
): Promise<RenewableSignIn | null> {
  const token = readRequestCookie(req, AUTH_COOKIE_NAME);
  if (!token) return null;
  const signIn = deps.authController.readSignIn(token);
  if (!signIn) return null;
  const lifetime = continueSignIn(signIn);
  if (!lifetime) return null;
  const session = await deps.resolveSession(token, verifyWithoutSection(deps));
  return session ? { signIn, lifetime, session } : null;
}

function sendRenewedSession(
  res: Response,
  { authController, auditLogger }: SessionRenewalDeps,
  {
    session,
    lifetime,
    ip,
  }: Pick<RenewableSignIn, "session" | "lifetime"> & { readonly ip: string },
): void {
  const { setCookieHeader } = authController.issueSessionCookie(session, lifetime);
  auditLogger.sessionRenewed({ userId: session.userId, role: session.role, ip });
  res.setHeader("Set-Cookie", setCookieHeader);
  res.json(endsOf(lifetime.signIn, lifetime.expiresAt));
}

function createRenewHandler(deps: SessionRenewalDeps): RequestHandler {
  return async (req: Request, res: Response) => {
    const renewable = await readRenewableSignIn(req, deps);
    if (!renewable) {
      refuse(res, HTTP.unauthorized, "Unauthorized");
      return;
    }
    const { signIn, lifetime, session } = renewable;

    // The last check before the answer. The page signs out only after a renewal under way
    // has answered, so the cleared cookie is the last one the browser gets.
    const allowed = await mayRenew(signIn, deps).catch(() => null);
    if (allowed === null) {
      // The present session goes on, so the page still learns when to warn.
      res.status(HTTP.serviceUnavailable).json(endsOf(signIn, signIn.tokenEndsAt));
      return;
    }
    if (!allowed) {
      refuse(res, HTTP.unauthorized, "Unauthorized");
      return;
    }

    const ip = req.ip ?? UNKNOWN_CLIENT_IP;
    sendRenewedSession(res, deps, { session, lifetime, ip });
  };
}

/** Mounted before the shared limiter of /auth, so renewals never use up the sign-in limit. */
export function mountSessionRenewal(expressApp: Express, deps: SessionRenewalDeps): void {
  const frontendUrl = requireEnv(deps.env, "FRONTEND_URL");
  expressApp.post(
    RENEW_ROUTE,
    refuseForeignPages(deriveLogoutOrigins(frontendUrl, deps.env.FRONTEND_URLS)),
    nameThePersonForTheLimiter(deps),
    deps.renewLimiter,
    createRenewHandler(deps),
  );
}
