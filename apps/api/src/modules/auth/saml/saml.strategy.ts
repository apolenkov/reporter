import {
  type PassportSamlConfig,
  Strategy as SamlStrategy,
  ValidateInResponseTo,
  type VerifyWithoutRequest,
} from "@node-saml/passport-saml";
import { type Role, SamlProfileSchema } from "@weeklyreport/shared";

import { requireEnv } from "../../../lib/dev-auth-fence/env.js";
import { SAML_ENV_KEYS } from "../../../lib/saml-env-keys/saml-env-keys.js";

export type SamlStrategyOptions = PassportSamlConfig & {
  devMode: boolean;
};

export interface VerifiedSamlProfile extends Record<string, unknown> {
  readonly samlId: string;
  readonly email: string;
  readonly displayName: string;
  readonly role: Role;
}

// Deliberately ANY, not all: a PARTIAL set is always a misconfiguration, so the
// caller proceeds into createSamlStrategyOptions, whose requireEnv fails loud
// naming the missing var instead of silently degrading to dev-login-only.
export function hasSamlEnv(env: NodeJS.ProcessEnv): boolean {
  return SAML_ENV_KEYS.some((key) => (env[key]?.trim() ?? "") !== "");
}

const validateNever = ValidateInResponseTo.never;
const validateAlways = ValidateInResponseTo.always;

// Tolerate small IdP/SP clock drift without accepting stale assertions.
const ACCEPTED_CLOCK_SKEW_MS = 5000;

export function createSamlStrategyOptions(env: NodeJS.ProcessEnv): SamlStrategyOptions {
  // Narrow `devMode` to non-production: production ignores `AUTH_DEV_MODE`, and
  // the boot fence in `lib/dev-auth-fence.ts` refuses to start if either
  // dev-auth flag is set under `NODE_ENV=production`.
  const devMode = env.NODE_ENV !== "production" && env.AUTH_DEV_MODE === "true";

  // devMode is the ONLY divergence, and only on InResponseTo replay checking —
  // one object so the signing/assertion options cannot drift between branches.
  return {
    devMode,
    callbackUrl: requireEnv(env, "KEYCLOAK_SAML_CALLBACK_URL"),
    entryPoint: requireEnv(env, "KEYCLOAK_SAML_ENTRY_POINT"),
    issuer: requireEnv(env, "KEYCLOAK_SAML_ISSUER"),
    idpCert: requireEnv(env, "KEYCLOAK_SAML_CERT"),
    validateInResponseTo: devMode ? validateNever : validateAlways,
    disableRequestedAuthnContext: true,
    signatureAlgorithm: "sha256",
    digestAlgorithm: "sha256",
    wantAssertionsSigned: true,
    wantAuthnResponseSigned: true,
    acceptedClockSkewMs: ACCEPTED_CLOCK_SKEW_MS,
  };
}

type ProfileVerification = { ok: true; profile: VerifiedSamlProfile } | { ok: false; error: Error };

function rejectProfile(message: string): ProfileVerification {
  return { ok: false, error: new Error(message) };
}

// Assertions do not assign application roles; admins do that after provision.
function toViewerProfile(
  identity: { nameID: string; email: string },
  displayName: string,
): VerifiedSamlProfile {
  return { samlId: identity.nameID, email: identity.email, displayName, role: "viewer" };
}

// `displayName` is optional in SamlProfileSchema but required downstream; a
// nameless assertion is a misconfigured IdP mapping and must fail provisioning,
// not persist a placeholder identity the admin has to hunt down.
export function verifySamlProfile(
  rawProfile: Record<string, unknown> | null | undefined,
): ProfileVerification {
  if (!rawProfile) {
    return rejectProfile("SAML profile is missing");
  }

  const parsed = SamlProfileSchema.safeParse({
    nameID: rawProfile.nameID,
    email: rawProfile.email,
    displayName: rawProfile.displayName ?? rawProfile.cn,
  });

  if (!parsed.success) {
    return rejectProfile("SAML profile missing required nameID/email attribute");
  }

  const displayName = parsed.data.displayName;
  if (!displayName || displayName.trim() === "") {
    return rejectProfile("SAML profile missing displayName attribute");
  }

  return { ok: true, profile: toViewerProfile(parsed.data, displayName) };
}

export function createSamlStrategy(options: SamlStrategyOptions): SamlStrategy {
  const verify: VerifyWithoutRequest = (profile, done) => {
    const result = verifySamlProfile(profile);
    if (!result.ok) {
      done(result.error);
      return;
    }
    done(null, result.profile);
  };

  return new SamlStrategy(options, verify, verify);
}
