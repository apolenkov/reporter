import type { PrismaClient } from "@prisma/client";
import type { DbRole } from "@weeklyreport/shared";
import { DEV_LOGIN_EMAIL_BY_ROLE, ROLE_HOME_PATH, roleSchema } from "@weeklyreport/shared";
import type { Express, NextFunction, Request, RequestHandler, Response } from "express";

import { loginAttemptsTotal } from "../../infrastructure/metrics/metrics.registry.js";
import type { createAuthController } from "./auth.controller.js";
import {
  buildUserSession,
  type ProvisionLeadWorkspace,
  type SamlProfile,
} from "./saml/user-session.js";

const HTTP_BAD_REQUEST = 400;
const HTTP_NOT_FOUND = 404;

// Dev-only auth surface, mounted only under AUTH_DEV_MODE (the boot fence
// forbids that flag under NODE_ENV=production) — nothing here reaches
// production. Its resync-vs-create-only role is fixed in auth-module-layering.

const DEV_LOGIN_DEFAULT_ROLE: DbRole = "head";
// The dev SAML-login shortcut signs in as admin (no real Keycloak locally).
const DEV_SAML_LOGIN_ROLE: DbRole = "admin";

export interface DevLoginDeps {
  prisma: PrismaClient;
  authController: ReturnType<typeof createAuthController>;
  provisionLeadWorkspace: ProvisionLeadWorkspace;
  frontendUrl: string;
}

const readQueryParam = (value: unknown): string | undefined =>
  typeof value === "string" ? value : undefined;

// An encoded slash, backslash or percent sign makes another address once decoded again.
const ENCODED_SEPARATOR = /%(?:2f|5c|25)/i;

// Parse against the app origin to normalize forms a string-prefix check misses.
// Return only pathname+search+hash for the caller's relative-path handoff.
export function safeRedirectPath(
  candidate: string | undefined,
  frontendUrl: string,
): string | null {
  // Only a path from the root: an empty, relative or absolute address is not one.
  if (!candidate?.startsWith("/") || /^\/[\\/]/.test(candidate)) return null;
  try {
    const { origin } = new URL(frontendUrl);
    const resolved = new URL(candidate, origin);
    // Dot segments may leave "//host", which the redirect would read as another site.
    if (resolved.origin !== origin) return null;
    const { pathname } = resolved;
    if (pathname.startsWith("//") || ENCODED_SEPARATOR.test(pathname)) return null;
    return `${resolved.pathname}${resolved.search}${resolved.hash}`;
  } catch {
    return null;
  }
}

// Rebuild from the normalized relative path returned by safeRedirectPath.
export function resolveDevLoginRedirectUrl(
  candidate: string | undefined,
  fallbackPath: string,
  frontendUrl: string,
): string {
  const safePath = safeRedirectPath(candidate, frontendUrl) ?? fallbackPath;
  return new URL(safePath, frontendUrl).toString();
}

// Dev shortcut for GET /auth/saml/login (no real Keycloak locally): sign in as
// admin via /auth/dev-login, preserving only a safe relative `next`.
function handleDevSamlLoginRedirect(req: Request, res: Response, frontendUrl: string): void {
  const params = new URLSearchParams({
    role: DEV_SAML_LOGIN_ROLE,
    email: DEV_LOGIN_EMAIL_BY_ROLE[DEV_SAML_LOGIN_ROLE],
  });
  const safeNext = safeRedirectPath(readQueryParam(req.query.next), frontendUrl);
  if (safeNext !== null) {
    params.set("redirect", safeNext);
  }
  res.redirect(`/auth/dev-login?${params.toString()}`);
}

// Resolves to an EXISTING seeded user (role's canonical email, or an explicit
// `?email=`); an unknown email returns null so the caller fails clearly rather
// than fabricating a phantom user from hardcoded defaults.
export async function resolveDevLoginIdentity(
  prisma: PrismaClient,
  role: DbRole,
  query: Request["query"],
): Promise<SamlProfile | null> {
  const email = readQueryParam(query.email) ?? DEV_LOGIN_EMAIL_BY_ROLE[role];

  const dbUser = await prisma.user.findFirst({
    where: { email },
    select: { name: true, samlId: true },
  });
  if (!dbUser) return null;

  return { email, role, displayName: dbUser.name, samlId: dbUser.samlId };
}

function rejectDevLogin(res: Response, status: number, error: string): void {
  loginAttemptsTotal.inc({ method: "dev-login", outcome: "fail" });
  res.status(status).json({ error });
}

interface DevSignIn {
  identity: SamlProfile;
  role: DbRole;
  redirect: unknown;
}

async function signInDevUser(res: Response, deps: DevLoginDeps, signIn: DevSignIn) {
  // resyncExisting: dev-login updates the live row on a ?role= switch,
  // unlike create-only SAML (auth-module-layering).
  const session = await buildUserSession(deps.prisma, signIn.identity, {
    provisionLeadWorkspace: deps.provisionLeadWorkspace,
    resyncExisting: true,
  });

  const { setCookieHeader } = deps.authController.issueSessionCookie(session);
  res.setHeader("Set-Cookie", setCookieHeader);
  loginAttemptsTotal.inc({ method: "dev-login", outcome: "success" });

  res.redirect(
    resolveDevLoginRedirectUrl(
      readQueryParam(signIn.redirect),
      ROLE_HOME_PATH[signIn.role],
      deps.frontendUrl,
    ),
  );
}

async function handleDevLogin(req: Request, res: Response, deps: DevLoginDeps): Promise<void> {
  const requestedRole = readQueryParam(req.query.role) ?? DEV_LOGIN_DEFAULT_ROLE;
  const parsedRole = roleSchema.safeParse(requestedRole);
  if (!parsedRole.success) {
    const error = `Invalid role: ${requestedRole}. Must be one of: ${roleSchema.options.join(", ")}`;
    rejectDevLogin(res, HTTP_BAD_REQUEST, error);
    return;
  }
  const validRole = parsedRole.data;

  const identity = await resolveDevLoginIdentity(deps.prisma, validRole, req.query);
  if (!identity) {
    const error = `No dev-login user found (role=${validRole}). Seed the database, or pass ?email= of an existing user.`;
    rejectDevLogin(res, HTTP_NOT_FOUND, error);
    return;
  }

  await signInDevUser(res, deps, { identity, role: validRole, redirect: req.query.redirect });
}

function createDevLoginHandler(deps: DevLoginDeps): RequestHandler {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      await handleDevLogin(req, res, deps);
    } catch (error) {
      loginAttemptsTotal.inc({ method: "dev-login", outcome: "fail" });
      next(error);
    }
  };
}

// The GET /auth/saml/login dev shortcut is registered here INSTEAD of the
// production passport handler (Express first-match), so the two are mutually
// exclusive by construction.
export function mountDevLoginRoutes(expressApp: Express, deps: DevLoginDeps): void {
  expressApp.get("/auth/saml/login", (req, res) => {
    handleDevSamlLoginRedirect(req, res, deps.frontendUrl);
  });
  expressApp.get("/auth/dev-login", createDevLoginHandler(deps));
}
