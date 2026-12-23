import { AUTH_COOKIE_NAME, type UserSession } from "@weeklyreport/shared";
import { stringifySetCookie } from "cookie";
import jwt from "jsonwebtoken";

import { requireEnv } from "../../lib/dev-auth-fence/env.js";
import { isStrongJwtSecret, MIN_JWT_SECRET_LENGTH } from "../../lib/dev-auth-fence/jwt-secret.js";
import {
  type PresentedSignIn,
  readSignInClaims,
  SESSION_TTL_SECONDS,
  sessionClaimsSchema,
  type SessionLifetime,
  startSignIn,
} from "./session-renewal/session-token.js";

// HS256 pinned on verify + a 32-char meaningful secret floor — required by
// jwt-session-integrity (an unpinned alg or a short secret is forgeable).
const SESSION_JWT_ALGORITHM = "HS256" as const;

export interface JwtSigner {
  signSession: (payload: UserSession, lifetime?: SessionLifetime) => string;
  verifySession: (token: string) => UserSession;
  // Only renewal and sign-out need the sign-in behind a token; null when it cannot be trusted.
  readSignIn: (token: string) => PresentedSignIn | null;
}

function requireJwtSecret(env: Record<string, unknown>): string {
  // Layered on the generic presence helper: presence first (same error message
  // as every other required var), then the symmetric-secret strength floor.
  const secret = requireEnv(env, "AUTH_JWT_SECRET");

  if (!isStrongJwtSecret(secret)) {
    throw new Error(
      `AUTH_JWT_SECRET is too short (must be >= ${MIN_JWT_SECRET_LENGTH} characters).`,
    );
  }

  return secret;
}

export function createJwtSigner(env: Record<string, unknown>): JwtSigner {
  const secret = requireJwtSecret(env);
  const verifyClaims = (token: string) =>
    jwt.verify(token, secret, { algorithms: [SESSION_JWT_ALGORITHM] });

  return {
    signSession(payload, { signIn, issuedAt, expiresAt } = startSignIn()) {
      const claims = {
        ...sessionClaimsSchema.parse(payload),
        auth_time: signIn.authTime,
        sid: signIn.sid,
        iat: issuedAt,
        exp: expiresAt,
      };

      return jwt.sign(claims, secret, { algorithm: SESSION_JWT_ALGORITHM });
    },
    verifySession(token) {
      // An older token may carry names in a former shape; they are read per request anyway.
      return sessionClaimsSchema.parse(verifyClaims(token));
    },
    readSignIn(token) {
      try {
        return readSignInClaims(verifyClaims(token), token);
      } catch {
        return null;
      }
    },
  };
}

export function createSessionCookie({
  token,
  env,
  // Logout reuses this with an empty token and maxAgeSeconds 0 so the cleared
  // cookie matches the set cookie's name and attributes exactly.
  maxAgeSeconds = SESSION_TTL_SECONDS,
}: {
  token: string;
  env: Record<string, unknown>;
  maxAgeSeconds?: number;
}): string {
  return stringifySetCookie({
    name: AUTH_COOKIE_NAME,
    value: token,
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: maxAgeSeconds,
  });
}

export function createAuthController(env: Record<string, unknown>): {
  issueSessionCookie(
    payload: UserSession,
    lifetime?: SessionLifetime,
  ): { token: string; setCookieHeader: string };
  verifySessionToken(token: string): UserSession;
  readSignIn(token: string): PresentedSignIn | null;
} {
  const jwtSigner = createJwtSigner(env);

  return {
    issueSessionCookie(payload: UserSession, lifetime = startSignIn()) {
      const token = jwtSigner.signSession(payload, lifetime);
      const maxAgeSeconds = lifetime.expiresAt - lifetime.issuedAt;

      return {
        token,
        setCookieHeader: createSessionCookie({ token, env, maxAgeSeconds }),
      };
    },
    verifySessionToken(token: string) {
      return jwtSigner.verifySession(token);
    },
    readSignIn(token: string) {
      return jwtSigner.readSignIn(token);
    },
  };
}
