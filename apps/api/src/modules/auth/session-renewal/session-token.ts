import { createHash, randomUUID } from "node:crypto";

import { MS_PER_SECOND, SECONDS_PER_HOUR, userSessionSchema } from "@weeklyreport/shared";
import { z } from "zod";

export const SESSION_TTL_SECONDS = SECONDS_PER_HOUR;
// Access lasts an hour from the sign-in; if a longer one is approved, change only this number.
const SIGN_IN_TTL_HOURS = 1;
export const SIGN_IN_TTL_SECONDS = SIGN_IN_TTL_HOURS * SECONDS_PER_HOUR;
// Two API replicas may disagree on the current second.
const CLOCK_SKEW_SECONDS = 5;

/** One real sign-in; every token renewed from it carries the same two values. */
interface SignIn {
  readonly authTime: number;
  readonly sid: string;
}

/** The sign-in of a token that a request brought. */
export interface PresentedSignIn extends SignIn {
  // The token is older than the sign-in claims: it may be renewed once.
  readonly singleRenewal: boolean;
  readonly tokenEndsAt: number;
}

/** When a token starts and ends, in seconds, and which sign-in it belongs to. */
export interface SessionLifetime {
  readonly signIn: SignIn;
  readonly issuedAt: number;
  readonly expiresAt: number;
}

/**
 * What a session token carries of the session. The names of the group and the
 * organization and a viewer's groups are read from the database per request.
 */
export const sessionClaimsSchema = userSessionSchema.unwrap().omit({
  organization: true,
  reportingGroupName: true,
  viewerGroupAccess: true,
});

const secondSchema = z.int().positive();

const signInClaimsSchema = z
  .object({
    iat: secondSchema,
    exp: secondSchema,
    auth_time: secondSchema.optional(),
    sid: z.uuid().optional(),
  })
  .refine(({ auth_time: authTime, sid }) => (authTime === undefined) === (sid === undefined))
  .refine(({ auth_time: authTime, iat }) => authTime === undefined || authTime <= iat)
  .refine(({ iat }) => iat <= nowInSeconds() + CLOCK_SKEW_SECONDS);

function nowInSeconds(): number {
  return Math.floor(Date.now() / MS_PER_SECOND);
}

export function signInEndsAt(signIn: SignIn): number {
  return signIn.authTime + SIGN_IN_TTL_SECONDS;
}

export function secondsLeftOfSignIn(signIn: SignIn): number {
  return signInEndsAt(signIn) - nowInSeconds();
}

export function startSignIn(): SessionLifetime {
  const issuedAt = nowInSeconds();
  return {
    signIn: { authTime: issuedAt, sid: randomUUID() },
    issuedAt,
    expiresAt: issuedAt + SESSION_TTL_SECONDS,
  };
}

/** The next hour of a sign-in, or what is left of it; null when nothing is left. */
export function continueSignIn(presented: PresentedSignIn): SessionLifetime | null {
  // The replica of the sign-in may be ahead: a token issued before its own sign-in is not readable.
  const issuedAt = Math.max(nowInSeconds(), presented.authTime);
  const expiresAt = Math.min(issuedAt + SESSION_TTL_SECONDS, signInEndsAt(presented));
  if (expiresAt <= issuedAt) return null;
  const { authTime, sid, singleRenewal } = presented;
  return {
    signIn: { authTime, sid: singleRenewal ? randomUUID() : sid },
    issuedAt,
    expiresAt,
  };
}

/** Reads the sign-in from verified claims; null when they are incomplete or contradict each other. */
export function readSignInClaims(claims: unknown, token: string): PresentedSignIn | null {
  const parsed = signInClaimsSchema.safeParse(claims);
  if (!parsed.success) return null;
  const { iat, exp: tokenEndsAt, auth_time: authTime, sid } = parsed.data;
  return authTime === undefined || sid === undefined
    ? {
        authTime: iat,
        sid: createHash("sha256").update(token).digest("hex"),
        singleRenewal: true,
        tokenEndsAt,
      }
    : { authTime, sid, singleRenewal: false, tokenEndsAt };
}
