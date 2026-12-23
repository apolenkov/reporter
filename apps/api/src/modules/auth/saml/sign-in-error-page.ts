import type { RequestHandler, Response } from "express";

import { RATE_LIMIT_REFUSAL_PAGE } from "../../../infrastructure/throttler/rate-limit.middleware.js";
import { ReportingGroupRequiredError, SamlIdentityMismatchError } from "./user-session.js";

export type SignInErrorReason =
  "account_not_ready" | "invalid_assertion" | "sign_in_failed" | "too_many_attempts";

// The browser itself opens these two; every other /auth route answers a script.
const SIGN_IN_NAVIGATIONS: ReadonlySet<string> = new Set([
  "GET /auth/saml/login",
  "POST /auth/saml/callback",
]);

// FRONTEND_URL is a validated URL but may carry a trailing slash; resolve
// the fixed error path against it instead of concatenating.
function signInErrorPage(frontendUrl: string, reason: SignInErrorReason): string {
  return new URL(`/auth/error?reason=${reason}`, frontendUrl).toString();
}

export function redirectToSignInError(
  res: Response,
  frontendUrl: string,
  reason: SignInErrorReason,
): void {
  res.redirect(signInErrorPage(frontendUrl, reason));
}

// One reason for both account problems: the page must not tell which emails are taken.
export function signInErrorReason(error: unknown): SignInErrorReason {
  return error instanceof ReportingGroupRequiredError || error instanceof SamlIdentityMismatchError
    ? "account_not_ready"
    : "sign_in_failed";
}

/** Goes ahead of the sign-in limiter: a refused person gets a page, not the limiter's JSON. */
export function createSignInRefusalPage(frontendUrl: string): RequestHandler {
  const page = signInErrorPage(frontendUrl, "too_many_attempts");
  return (req, res, next) => {
    if (SIGN_IN_NAVIGATIONS.has(`${req.method} ${req.path}`)) {
      Object.assign(res.locals, { [RATE_LIMIT_REFUSAL_PAGE]: page });
    }
    next();
  };
}
