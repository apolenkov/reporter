// The stand secrets both bootstrap scripts generate and require.
import { fail } from "./proc.ts";

interface SecretSpec {
  readonly name: string;
  readonly bytes: number;
  readonly prefix: string;
}

const KEY_BYTES = 32;
const DB_BYTES = 16;
const ADMIN_BYTES = 12;
const PASSWORD_BYTES = 4;

const secret = (name: string, bytes: number, prefix = ""): SecretSpec => ({
  name,
  bytes,
  prefix,
});

export const SECRET_SPECS: readonly SecretSpec[] = [
  secret("DB_PASSWORD", DB_BYTES),
  secret("AUTH_JWT_SECRET", KEY_BYTES),
  secret("PDF_EXPORT_JWT_SECRET", KEY_BYTES),
  secret("AI_PROVIDER_CONFIG_ENCRYPTION_KEY", KEY_BYTES),
  secret("KC_ADMIN_PASSWORD", ADMIN_BYTES),
  secret("PW_LEAD1", PASSWORD_BYTES, "Wr-lead1-"),
  secret("PW_HEAD", PASSWORD_BYTES, "Wr-head-"),
  secret("PW_VIEWER", PASSWORD_BYTES, "Wr-viewer-"),
  secret("PW_ADMIN", PASSWORD_BYTES, "Wr-admin-"),
];

export function requireSecrets(): void {
  for (const { name } of SECRET_SPECS) {
    if (!process.env[name]) fail(`Missing required secret: ${name}`);
  }
}

/** A variable the script cannot go on without (`set -u`). */
export function env(name: string): string {
  return process.env[name] ?? fail(`${name}: unbound variable`);
}
