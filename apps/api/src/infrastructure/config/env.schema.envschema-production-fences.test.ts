import { describe, expect, it } from "vitest";

import { envSchema } from "./env.schema";
import { REPORT_ASSISTANT_ENV_KEYS } from "./report-assistant-env-keys";

// A complete env that satisfies every required field, so each test can flip or
// omit exactly one knob and attribute the pass/fail to it. The schema has no
// defaults: every key here is mandatory for a successful parse.
const COMPLETE = {
  NODE_ENV: "production",
  PORT: "3001",
  API_HOST: "0.0.0.0",
  DATABASE_URL: "postgresql://user:pass@localhost:5432/db",
  FRONTEND_URL: "https://app.example.com",
  APP_BASE_URL: "https://app.example.com",
  AUTH_DEV_MODE: "false",
  LOG_LEVEL: "info",
  AUTH_JWT_SECRET: "a-production-secret-at-least-32-chars",
  REDIS_HOST: "localhost",
  REDIS_PORT: "6379",
  REDIS_DB: "0",
  REDIS_MAXMEMORY_BYTES: "209715200",
  OTEL_SDK_DISABLED: "false",
  OTEL_TRACES_SAMPLER_ARG: "0.1",
  PDF_BASE_URL: "https://app.example.com",
  GOTENBERG_URL: "http://gotenberg:3000",
  PDF_OUTPUT_DIR: "/var/lib/weeklyreport/pdfs",
  PDF_EXPORT_JWT_SECRET: "a-production-pdf-secret-at-least-32-chars",
  SMTP_HOST: "smtp.example.com",
  SMTP_PORT: "587",
  SMTP_FROM: "noreply@example.com",
  KEYCLOAK_SAML_CALLBACK_URL: "https://app.example.com/auth/saml/callback",
  KEYCLOAK_SAML_ENTRY_POINT: "https://idp.example.com/saml/sso",
  KEYCLOAK_SAML_ISSUER: "weeklyreport",
  KEYCLOAK_SAML_CERT: "MIIC-fake-cert-material",
  HEAP_HEALTH_THRESHOLD_BYTES: "1610612736",
  DB_POOL_MAX: "10",
  DB_POOL_IDLE_TIMEOUT_MS: "10000",
  DB_POOL_CONNECTION_TIMEOUT_MS: "0",
  OTEL_SERVICE_VERSION: "84221c6d",
  [REPORT_ASSISTANT_ENV_KEYS.providerConfigEncryptionKey]:
    "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=",
  [REPORT_ASSISTANT_ENV_KEYS.providerConfigKeyVersion]: "1",
  [REPORT_ASSISTANT_ENV_KEYS.providerAllowedOrigins]:
    "https://api.mistral.ai,https://openrouter.ai,https://api.groq.com,https://api.jina.ai,https://api.openai.com",
  [REPORT_ASSISTANT_ENV_KEYS.outboundDataApproved]: "false",
  [REPORT_ASSISTANT_ENV_KEYS.inputVersion]: "1",
  [REPORT_ASSISTANT_ENV_KEYS.similarityThreshold]: "0.55",
  [REPORT_ASSISTANT_ENV_KEYS.candidateLimit]: "500",
  [REPORT_ASSISTANT_ENV_KEYS.readThroughLimit]: "16",
  [REPORT_ASSISTANT_ENV_KEYS.exhaustiveLimit]: "200",
  [REPORT_ASSISTANT_ENV_KEYS.contextTokenBudget]: "8000",
  [REPORT_ASSISTANT_ENV_KEYS.providerTimeoutMs]: "30000",
  [REPORT_ASSISTANT_ENV_KEYS.plannerMaxTokens]: "1500",
  [REPORT_ASSISTANT_ENV_KEYS.answerMaxTokens]: "2000",
  [REPORT_ASSISTANT_ENV_KEYS.embeddingBatchSize]: "32",
  [REPORT_ASSISTANT_ENV_KEYS.embeddingTokenBudget]: "8000",
} as const;

describe("envSchema — production fences", () => {
  it.each(["AUTH_JWT_SECRET", "PDF_EXPORT_JWT_SECRET"])(
    "rejects a placeholder %s in production",
    (key) => {
      expect(
        envSchema.safeParse({
          ...COMPLETE,
          [key]: "change-me-in-production-min-32-chars!!",
        }).success,
      ).toBe(false);
    },
  );

  it.each(["AUTH_JWT_SECRET", "PDF_EXPORT_JWT_SECRET"])(
    "rejects a whitespace-padded placeholder %s in production",
    (key) => {
      expect(
        envSchema.safeParse({
          ...COMPLETE,
          [key]: "  change-me-in-production-min-32-chars!!  ",
        }).success,
      ).toBe(false);
    },
  );

  it.each(["AUTH_JWT_SECRET", "PDF_EXPORT_JWT_SECRET"])(
    "rejects whitespace-only or meaningfully short %s",
    (key) => {
      for (const secret of [" ".repeat(32), ` ${"a".repeat(31)} `]) {
        expect(
          envSchema.safeParse({ ...COMPLETE, [key]: secret }).success,
        ).toBe(false);
      }
    },
  );

  it.each(["AUTH_JWT_SECRET", "PDF_EXPORT_JWT_SECRET"] as const)(
    "accepts a padded %s whose meaningful length meets the floor",
    (key) => {
      const result = envSchema.safeParse({
        ...COMPLETE,
        [key]: `  ${"k".repeat(32)}  `,
      });
      expect(result.success).toBe(true);
      // The accepted value is preserved byte-for-byte for the JWT signer.
      if (result.success)
        expect(result.data[key]).toBe(`  ${"k".repeat(32)}  `);
    },
  );

  it.each([
    ["OTEL_SDK_DISABLED", "1"],
    ["CLIENT_LOG_FORWARDING", "TRUE"],
    ["AUTH_DEV_MODE_ALLOW_TEST", "yes"],
  ])("rejects malformed boolean flag %s=%s", (key, value) => {
    expect(envSchema.safeParse({ ...COMPLETE, [key]: value }).success).toBe(
      false,
    );
  });

  it("forbids AUTH_DEV_MODE=true in production", () => {
    const result = envSchema.safeParse({ ...COMPLETE, AUTH_DEV_MODE: "true" });
    expect(result.success).toBe(false);
  });

  it("allows AUTH_DEV_MODE=true outside production", () => {
    const result = envSchema.safeParse({
      ...COMPLETE,
      NODE_ENV: "development",
      AUTH_DEV_MODE: "true",
    });
    expect(result.success).toBe(true);
  });

  it.each(["TRUE", "ture", "1", ""] as const)(
    "rejects invalid AUTH_DEV_MODE value %j",
    (AUTH_DEV_MODE) => {
      expect(envSchema.safeParse({ ...COMPLETE, AUTH_DEV_MODE }).success).toBe(
        false,
      );
    },
  );

  it.each(["https://a.example.com,*", "https://*.example.com"] as const)(
    "rejects wildcard FRONTEND_URLS shape %s in production",
    (FRONTEND_URLS) => {
      const result = envSchema.safeParse({
        ...COMPLETE,
        FRONTEND_URLS,
      });
      expect(result.success).toBe(false);
    },
  );

  it("requires SMTP_HOST in production", () => {
    const { SMTP_HOST: _omit, ...without } = COMPLETE;
    expect(envSchema.safeParse(without).success).toBe(false);
  });

  it("requires SMTP_FROM in production", () => {
    const { SMTP_FROM: _omit, ...without } = COMPLETE;
    expect(envSchema.safeParse(without).success).toBe(false);
  });

  it("requires SMTP_PORT in production", () => {
    const { SMTP_PORT: _omit, ...without } = COMPLETE;
    expect(envSchema.safeParse(without).success).toBe(false);
  });

  it.each([
    [{ SMTP_USER: "mailer" }, "SMTP_PASS"],
    [{ SMTP_PASS: "s3cret" }, "SMTP_USER"],
    [{ SMTP_USER: "mailer", SMTP_PASS: " ".repeat(3) }, "SMTP_PASS"],
  ])(
    "rejects a half-configured SMTP auth pair %o (issue on %s)",
    (extra, issuePath) => {
      const result = envSchema.safeParse({ ...COMPLETE, ...extra });
      expect(result.success).toBe(false);
      if (result.success) return;
      expect(
        result.error.issues.some(
          (issue) =>
            issue.path[0] === issuePath &&
            issue.message.includes("SMTP_USER and SMTP_PASS"),
        ),
      ).toBe(true);
    },
  );

  it.each([
    {},
    { SMTP_USER: "mailer", SMTP_PASS: "s3cret" },
    { SMTP_USER: " ".repeat(3), SMTP_PASS: "" },
  ])("accepts a complete or fully absent SMTP auth pair %o", (extra) => {
    expect(envSchema.safeParse({ ...COMPLETE, ...extra }).success).toBe(true);
  });

  it("rejects whitespace-only SMTP_HOST/SMTP_FROM in production", () => {
    const result = envSchema.safeParse({
      ...COMPLETE,
      SMTP_HOST: " ".repeat(3),
      SMTP_FROM: " ".repeat(3),
    });
    expect(result.success).toBe(false);
  });

  it("accepts production with SMTP host, port, and sender set", () => {
    expect(envSchema.safeParse(COMPLETE).success).toBe(true);
  });

  it("allows absent SMTP_HOST/SMTP_PORT/SMTP_FROM outside production", () => {
    const {
      SMTP_HOST: _host,
      SMTP_PORT: _port,
      SMTP_FROM: _from,
      ...without
    } = COMPLETE;
    const result = envSchema.safeParse({
      ...without,
      NODE_ENV: "development",
    });
    expect(result.success).toBe(true);
  });

  it("requires a non-blank release version in production", () => {
    const { OTEL_SERVICE_VERSION: _omit, ...without } = COMPLETE;
    expect(envSchema.safeParse(without).success).toBe(false);
    expect(
      envSchema.safeParse({
        ...COMPLETE,
        OTEL_SERVICE_VERSION: " ".repeat(3),
      }).success,
    ).toBe(false);
  });

  it("allows the release version to be absent outside production", () => {
    const { OTEL_SERVICE_VERSION: _omit, ...without } = COMPLETE;
    expect(
      envSchema.safeParse({ ...without, NODE_ENV: "development" }).success,
    ).toBe(true);
  });

  // SAML config is required in production once dev-login is off, mirroring the
  // SMTP fence. The four vars stay optional in the object shape so dev-login
  // boots without an IdP; the fence lives entirely in superRefine.
  it.each([
    "KEYCLOAK_SAML_CALLBACK_URL",
    "KEYCLOAK_SAML_ENTRY_POINT",
    "KEYCLOAK_SAML_ISSUER",
    "KEYCLOAK_SAML_CERT",
  ] as const)("requires %s in production when AUTH_DEV_MODE=false", (key) => {
    const { [key]: _omit, ...without } = COMPLETE;
    const result = envSchema.safeParse(without);
    expect(result.success).toBe(false);
  });

  it("names the missing SAML var in the production issue path", () => {
    const { KEYCLOAK_SAML_ISSUER: _omit, ...without } = COMPLETE;
    const result = envSchema.safeParse(without);
    expect(result.success).toBe(false);
    if (!result.success) {
      const paths = result.error.issues.map((issue) => issue.path.join("."));
      expect(paths).toContain("KEYCLOAK_SAML_ISSUER");
    }
  });

  it("rejects whitespace-only SAML vars in production", () => {
    const result = envSchema.safeParse({
      ...COMPLETE,
      KEYCLOAK_SAML_ISSUER: " ".repeat(3),
    });
    expect(result.success).toBe(false);
  });

  it("accepts production with all four SAML vars set", () => {
    expect(envSchema.safeParse(COMPLETE).success).toBe(true);
  });

  it("allows absent SAML vars outside production", () => {
    const {
      KEYCLOAK_SAML_CALLBACK_URL: _cb,
      KEYCLOAK_SAML_ENTRY_POINT: _ep,
      KEYCLOAK_SAML_ISSUER: _iss,
      KEYCLOAK_SAML_CERT: _cert,
      ...without
    } = COMPLETE;
    const result = envSchema.safeParse({
      ...without,
      NODE_ENV: "development",
    });
    expect(result.success).toBe(true);
  });
});
