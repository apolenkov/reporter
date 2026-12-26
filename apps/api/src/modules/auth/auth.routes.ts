import type { Strategy as SamlStrategy } from "@node-saml/passport-saml";
import type { PrismaClient } from "@prisma/client";
import { AUTH_COOKIE_NAME, type UserSession } from "@weeklyreport/shared";
import type { Express, NextFunction, Request, RequestHandler, Response } from "express";
import express from "express";
import passport from "passport";

import { SAML_CALLBACK_URLENCODED_LIMIT } from "../../infrastructure/http/ingress-limits.js";
import { loginAttemptsTotal } from "../../infrastructure/metrics/metrics.registry.js";
import { ANONYMOUS_USER_ID, UNKNOWN_CLIENT_IP } from "../../lib/actor-sentinels.js";
import type { AuditLogger } from "../../lib/audit-logger.js";
import { requireEnv } from "../../lib/dev-auth-fence/env.js";
import { readRequestCookie } from "../../lib/logger/request-boundary.js";
import type { SessionRevocationService } from "../admin/index.js";
import { type createAuthController, createSessionCookie } from "./auth.controller.js";
import { mountDevLoginRoutes } from "./dev-login.routes.js";
import { redirectToSignInError, signInErrorReason } from "./saml/sign-in-error-page.js";
import {
  buildUserSession,
  type ProvisionLeadWorkspace,
  type SamlProfile,
} from "./saml/user-session.js";
import { secondsLeftOfSignIn } from "./session-renewal/session-token.js";

interface AuthRouteDeps {
  prisma: PrismaClient;
  authController: ReturnType<typeof createAuthController>;
  auditLogger: AuditLogger;
  // Never rejects: a sign-out must succeed without Redis.
  signInRevocation: Pick<SessionRevocationService, "endSignIn">;
  provisionLeadWorkspace: ProvisionLeadWorkspace;
  // Sends the internal cause of a failed sign-in to logs and error tracking.
  reportSignInFailure: (error: unknown) => void;
  frontendUrl: string;
  env: NodeJS.ProcessEnv;
}

// A broken logger or error tracker must not cost the person the error page.
function reportWithoutThrowing(
  deps: Pick<AuthRouteDeps, "reportSignInFailure">,
  error: unknown,
): void {
  try {
    deps.reportSignInFailure(error);
  } catch {
    // The failure is already audited and metered.
  }
}

function rejectSamlAssertion(
  deps: Pick<AuthRouteDeps, "auditLogger" | "frontendUrl">,
  req: Request,
  res: Response,
): void {
  deps.auditLogger.loginFail({
    userId: ANONYMOUS_USER_ID,
    role: null,
    ip: req.ip ?? UNKNOWN_CLIENT_IP,
    reason: "invalid_assertion",
  });
  loginAttemptsTotal.inc({ method: "saml", outcome: "fail" });
  redirectToSignInError(res, deps.frontendUrl, "invalid_assertion");
}

interface HttpExchange {
  req: Request;
  res: Response;
}

interface MiddlewareExchange extends HttpExchange {
  next: NextFunction;
}

export function createSamlAuthenticationCallback(
  deps: Pick<AuthRouteDeps, "auditLogger" | "frontendUrl">,
  { req, res, next }: MiddlewareExchange,
): passport.AuthenticateCallback {
  return (error, user) => {
    if (error || !user) {
      rejectSamlAssertion(deps, req, res);
      return;
    }
    // Passport leaves this assignment to a custom callback.
    Object.assign(req, { user });
    next();
  };
}

function createSamlAuthenticationHandler(deps: AuthRouteDeps): RequestHandler {
  return (req: Request, res: Response, next: NextFunction) => {
    const authenticate = passport.authenticate(
      "saml",
      { session: false },
      createSamlAuthenticationCallback(deps, { req, res, next }),
    ) as RequestHandler;
    authenticate(req, res, next);
  };
}

type SignInFailureDeps = Pick<AuthRouteDeps, "auditLogger" | "frontendUrl" | "reportSignInFailure">;

// The audit record carries a fixed reason only; the internal detail goes to the
// error path (Sentry/logs), not the SIEM audit envelope.
function failSignIn(deps: SignInFailureDeps, { req, res }: HttpExchange, error: unknown): void {
  deps.auditLogger.loginFail({
    userId: ANONYMOUS_USER_ID,
    role: null,
    ip: req.ip ?? UNKNOWN_CLIENT_IP,
    reason: "callback-error",
  });
  loginAttemptsTotal.inc({ method: "saml", outcome: "fail" });
  reportWithoutThrowing(deps, error);
  redirectToSignInError(res, deps.frontendUrl, signInErrorReason(error));
}

// A middleware failure (the strategy, an oversized body) would end on Express's
// default handler with a raw page; the person gets the sign-in error page instead.
function orSignInError(deps: SignInFailureDeps, handler: RequestHandler): RequestHandler {
  return (req, res, next) => {
    handler(req, res, (error?: unknown) => {
      if (error) failSignIn(deps, { req, res }, error);
      else next();
    });
  };
}

type SamlCallbackHandler = (req: Request, res: Response) => Promise<void>;

export function createSamlCallbackHandler(deps: AuthRouteDeps): SamlCallbackHandler {
  return async (req: Request, res: Response) => {
    try {
      const profile = req.user as SamlProfile | undefined;

      if (!profile) {
        rejectSamlAssertion(deps, req, res);
        return;
      }

      const session = await buildUserSession(deps.prisma, profile, {
        provisionLeadWorkspace: deps.provisionLeadWorkspace,
      });
      const { setCookieHeader } = deps.authController.issueSessionCookie(session);

      deps.auditLogger.loginSuccess({
        userId: session.userId,
        role: session.role,
        ip: req.ip ?? UNKNOWN_CLIENT_IP,
      });
      loginAttemptsTotal.inc({ method: "saml", outcome: "success" });

      res.setHeader("Set-Cookie", setCookieHeader);
      res.redirect(deps.frontendUrl);
    } catch (error) {
      // Any post-passport failure is still a failed login.
      failSignIn(deps, { req, res }, error);
    }
  };
}

const HTTP_FORBIDDEN = 403;

// Normalize FRONTEND_URL(S) to bare origins; raw string compare fails on trailing slash.
export function deriveLogoutOrigins(
  frontendUrl: string,
  frontendUrlsCsv: string | undefined,
): ReadonlySet<string> {
  const toOrigin = (value: string): string | null => {
    try {
      return new URL(value).origin;
    } catch {
      return null;
    }
  };
  return new Set(
    [frontendUrl, ...(frontendUrlsCsv?.split(",") ?? [])]
      .map((entry) => entry.trim())
      .filter(Boolean)
      .map(toOrigin)
      .filter((origin): origin is string => origin !== null),
  );
}

type LogoutDeps = Pick<
  AuthRouteDeps,
  "auditLogger" | "authController" | "env" | "signInRevocation"
> & { allowedOrigins: ReadonlySet<string> };

// No session → anonymous/null so SIEM sees no-session logout (not a fake role).
function auditLogout(auditLogger: AuditLogger, request: Request): void {
  const reqUser = (request as Request & { user?: UserSession }).user;
  auditLogger.logout({
    userId: reqUser?.userId ?? ANONYMOUS_USER_ID,
    role: reqUser?.role ?? null,
    ip: request.ip ?? UNKNOWN_CLIENT_IP,
  });
}

export function createLogoutHandler(deps: LogoutDeps): RequestHandler {
  return async (request: Request, res: Response) => {
    // Present Origin must be a configured frontend origin; missing Origin passes
    // (same-origin form / server-to-server), matching revalidate-org CSRF.
    const requestOrigin = request.headers.origin;
    if (requestOrigin !== undefined && !deps.allowedOrigins.has(requestOrigin)) {
      res.status(HTTP_FORBIDDEN).json({ error: "Forbidden" });
      return;
    }

    auditLogout(deps.auditLogger, request);

    // A copy of the token must not be renewed after this sign-out.
    const token = readRequestCookie(request, AUTH_COOKIE_NAME);
    const signIn = token ? deps.authController.readSignIn(token) : null;
    if (signIn) {
      await deps.signInRevocation.endSignIn(signIn.sid, secondsLeftOfSignIn(signIn));
    }

    // Reuse the cookie issuer with an empty token + maxAge 0 so the cleared
    // cookie matches the set cookie's name and attributes exactly.
    res.setHeader(
      "Set-Cookie",
      createSessionCookie({ token: "", env: deps.env, maxAgeSeconds: 0 }),
    );
    res.redirect("/");
  };
}

// Dev-login-only: callback stays mounted as 503 so misdirected assertions
// report "not configured", not 404.
export function createSamlUnavailableHandler(): (req: Request, res: Response) => void {
  const HTTP_SERVICE_UNAVAILABLE = 503;
  // Express passes the request and the response by position; the unused one must keep its slot.
  return (_req, res) => {
    res
      .status(HTTP_SERVICE_UNAVAILABLE)
      .json({ error: "SAML is not configured on this deployment" });
  };
}

function mountUnconfiguredSamlCallback(expressApp: Express, env: NodeJS.ProcessEnv): void {
  // main.ts only omits the strategy in the dev-login-only posture; anything
  // else reaching here is a wiring bug — refuse to boot rather than serve
  // an auth surface with no way to log in.
  if (env.AUTH_DEV_MODE !== "true") {
    throw new Error("mountAuthRoutes: a SAML strategy is required when AUTH_DEV_MODE is off");
  }
  expressApp.post("/auth/saml/callback", createSamlUnavailableHandler());
}

// GET /auth/saml/login — Express picks the first registered route. In dev the
// dev-login module has already mounted a shortcut here INSTEAD of the
// passport handler; outside dev mode the real SAML entrypoint is registered.
function mountSamlLoginRoute(expressApp: Express, deps: AuthRouteDeps): void {
  if (deps.env.AUTH_DEV_MODE !== "true") {
    expressApp.get(
      "/auth/saml/login",
      passport.initialize(),
      // @types/passport types authenticate() as `any`; it is a RequestHandler.
      orSignInError(deps, passport.authenticate("saml", { session: false }) as RequestHandler),
    );
  }
}

function mountSamlRoutes(
  expressApp: Express,
  samlStrategy: SamlStrategy | undefined,
  deps: AuthRouteDeps,
): void {
  if (!samlStrategy) {
    mountUnconfiguredSamlCallback(expressApp, deps.env);
    return;
  }

  // passport @types depend on express@4, project uses express@5 — cast required
  passport.use("saml", samlStrategy as unknown as passport.Strategy);

  mountSamlLoginRoute(expressApp, deps);

  expressApp.post(
    "/auth/saml/callback",
    orSignInError(
      deps,
      express.urlencoded({ extended: false, limit: SAML_CALLBACK_URLENCODED_LIMIT }),
    ),
    passport.initialize(),
    createSamlAuthenticationHandler(deps),
    createSamlCallbackHandler(deps),
  );
}

export function mountAuthRoutes(
  expressApp: Express,
  samlStrategy: SamlStrategy | undefined,
  context: Omit<AuthRouteDeps, "frontendUrl">,
): void {
  // FRONTEND_URL is required by env.schema in every posture; auth routing has
  // no local fallback because redirect authority is security-sensitive.
  const { env } = context;
  const frontendUrl = requireEnv(env, "FRONTEND_URL");
  const deps: AuthRouteDeps = { ...context, frontendUrl };

  if (env.AUTH_DEV_MODE === "true") {
    mountDevLoginRoutes(expressApp, deps);
  }

  mountSamlRoutes(expressApp, samlStrategy, deps);

  expressApp.post(
    "/auth/logout",
    createLogoutHandler({
      ...deps,
      allowedOrigins: deriveLogoutOrigins(frontendUrl, env.FRONTEND_URLS),
    }),
  );
}
