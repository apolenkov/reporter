import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

import { test } from "vitest";

import { mergeNextEnvironment } from "../../../../apps/web/scripts/run-next.ts";

const read = (path: string): string => readFileSync(resolve(path), "utf8");
const readDocs = (...paths: string[]) => paths.map(read).join("\n");
const onboarding = readDocs(
  "docs/onboarding.md",
  "docs/onboarding-environment.md",
  "docs/onboarding-database.md",
  "docs/onboarding-openspec.md",
);
const readme = read("README.md");
const localEnvironment = read(".env.example");
const integrationEnvironment = read(".env.test.example");
const dashboardProviders = "deploy/helm/weeklyreport/observability/grafana/provisioning/dashboards";
const operationalDashboardProvider = read(`${dashboardProviders}/weeklyreport.yml`);
const productDashboardProvider = read(`${dashboardProviders}/product-telemetry.yml`);
const localDependencies = read("deploy/local-dev/deps.yaml");
const localBootstrap = read("prisma/operations/bootstrap-local.ts");
const apiBootstrap = read("apps/api/src/bootstrap/api-bootstrap.ts");
const caddyReadme = read("deploy/helm/weeklyreport/README.md");
const packageJson = JSON.parse(read("package.json")) as {
  readonly scripts: Readonly<Record<string, string | undefined>>;
};
const apiPackageJson = JSON.parse(read("apps/api/package.json")) as {
  readonly scripts: Readonly<Record<string, string | undefined>>;
};
const webPackageJson = JSON.parse(read("apps/web/package.json")) as {
  readonly scripts: Readonly<Record<string, string | undefined>>;
};

const assertLocalBootstrapContract = (environmentExample: string, quickStart: string): void => {
  const target = "postgresql://weeklyreport:localdev@localhost:5432/weeklyreport_e2e";
  assert.ok(environmentExample.includes(`DATABASE_URL=${target}`));
  assert.ok(environmentExample.includes(`E2E_DATABASE_URL=${target}`));
  assert.equal(
    packageJson.scripts["db:bootstrap:local"],
    "node --import tsx prisma/operations/bootstrap-local.ts",
  );
  assert.ok(
    quickStart.includes(
      "PRISMA_USER_CONSENT_FOR_DANGEROUS_AI_ACTION='e2e test database only' \\\n  pnpm db:bootstrap:local demo",
    ),
  );
  assert.ok(onboarding.includes("Каждый шаг повторно проверяет guard и согласие"));
  for (const script of ["create-e2e-database.ts", "migrate-deploy.ts", "seed-profile.ts"]) {
    assert.ok(localBootstrap.includes(script));
  }
  assert.match(localDependencies, /name: POSTGRES_DB, value: weeklyreport_e2e/u);
  assert.match(localDependencies, /name: POSTGRES_PASSWORD, value: localdev/u);
  assert.ok(localEnvironment.includes("POSTGRES_DB=weeklyreport_e2e"));
};

test("local quick start bootstraps one exact guarded database", () => {
  assertLocalBootstrapContract(localEnvironment, readme);
});

test("local bootstrap contract rejects target and consent drift", () => {
  const wrongTarget = localEnvironment.replaceAll("/weeklyreport_e2e", "/weeklyreport_dev");
  const wrongConsent = readme.replace(
    "PRISMA_USER_CONSENT_FOR_DANGEROUS_AI_ACTION='e2e test database only'",
    "PRISMA_USER_CONSENT_FOR_DANGEROUS_AI_ACTION='yes'",
  );
  assert.notEqual(wrongTarget, localEnvironment);
  assert.notEqual(wrongConsent, readme);
  assert.throws(() => {
    assertLocalBootstrapContract(wrongTarget, readme);
  });
  assert.throws(() => {
    assertLocalBootstrapContract(localEnvironment, wrongConsent);
  });
});

const assertNativeApiEnvironment = (
  apiDevCommand: string | undefined,
  environmentExample: string,
  bootstrap: string,
): void => {
  assert.equal(
    apiDevCommand,
    "tsx watch --env-file-if-exists=../../.env --clear-screen=false --exclude '../../node_modules/**' --exclude 'node_modules/**' --exclude '.logs/**' --exclude 'storage/**' --include '../../packages/report-persistence/src/**' --include '../../packages/shared/src/**' src/main.ts",
  );
  assert.match(bootstrap, /await app\.listen\(env\.PORT, env\.API_HOST\)/);
  assert.match(environmentExample, /^API_HOST=127\.0\.0\.1$/mu);
};

test("API source development uses the supported TypeScript loader", () => {
  const apiDevCommand = apiPackageJson.scripts.dev;
  assertNativeApiEnvironment(apiDevCommand, read(".env.example"), apiBootstrap);
});

test("native API environment guard rejects a planted public listener", () => {
  const planted = read(".env.example").replace("API_HOST=127.0.0.1", "API_HOST=0.0.0.0");
  assert.notEqual(planted, read(".env.example"));
  assert.throws(() => {
    assertNativeApiEnvironment(apiPackageJson.scripts.dev, planted, apiBootstrap);
  });
});

const assertNativeWebRootEnvironment = (
  scripts: Readonly<Record<string, string | undefined>>,
  environmentExample: string,
): void => {
  assert.equal(
    scripts.dev,
    "node scripts/run-next.ts dev --webpack --hostname 127.0.0.1 --port 3000",
  );
  assert.equal(
    scripts.build,
    "node scripts/run-next.ts build --webpack && node scripts/check-page-weight.ts",
  );
  assert.match(environmentExample, /^PORT=3002$/mu);
  assert.match(environmentExample, /^API_URL=http:\/\/localhost:3002$/mu);
};

test("native Web dev and build load the root environment contract", () => {
  assertNativeWebRootEnvironment(webPackageJson.scripts, read(".env.example"));
  assert.equal(
    existsSync(resolve("apps/web/.env.example")),
    false,
    "Web-local env examples create a second, unsupported configuration source",
  );
  assert.doesNotMatch(localEnvironment, /^NEXT_PUBLIC_API_URL=/mu);
});

test("native Web environment guard rejects a planted split-brain script", () => {
  assert.throws(() => {
    assertNativeWebRootEnvironment(
      { ...webPackageJson.scripts, dev: "next dev --webpack" },
      read(".env.example"),
    );
  });
});

test("native Web root environment preserves explicit shell precedence", () => {
  assert.deepEqual(
    mergeNextEnvironment("API_URL=http://file\nFILE_ONLY=yes\n", {
      API_URL: "http://shell.test",
      SHELL_ONLY: "yes",
    }),
    {
      API_URL: "http://shell.test",
      FILE_ONLY: "yes",
      SHELL_ONLY: "yes",
    },
  );
});

test("a clean local environment enables both documented demo sign-in flags", () => {
  const environment = mergeNextEnvironment(localEnvironment, {}, "dev");
  assert.equal(environment.NODE_ENV, "development");
  assert.equal(environment.AUTH_DEV_MODE, "true");
  assert.equal(environment.NEXT_PUBLIC_AUTH_STUB, "true");
});

test("native Web uses the standard NODE_ENV for each Next command", () => {
  assert.equal(mergeNextEnvironment("NODE_ENV=development\n", {}, "build").NODE_ENV, "production");
  assert.equal(mergeNextEnvironment("NODE_ENV=production\n", {}, "dev").NODE_ENV, "development");
});

test("the native API sends mail to the local Mailpit", () => {
  assert.match(localDependencies, /name: mailpit\n/);
  assert.match(localEnvironment, /^SMTP_HOST=localhost$/m);
  assert.match(localEnvironment, /^SMTP_PORT=1025$/m);
});

test("Grafana providers own non-overlapping dashboard roots", () => {
  assert.match(
    operationalDashboardProvider,
    /path: \/var\/lib\/grafana\/dashboards\/weeklyreport\/operations/,
  );
  assert.match(
    productDashboardProvider,
    /path: \/var\/lib\/grafana\/dashboards\/weeklyreport\/product/,
  );
  assert.doesNotMatch(
    operationalDashboardProvider + productDashboardProvider,
    /path: \/var\/lib\/grafana\/dashboards\/weeklyreport\s*$/m,
  );
});

test("the edge keeps the metrics endpoint internal", () => {
  const caddy = read("deploy/helm/weeklyreport/files/Caddyfile");
  const apiPathMatcher =
    caddy.split("\n").find((line) => line.trimStart().startsWith("path ")) ?? "";
  assert.doesNotMatch(apiPathMatcher, /\/metrics/);
  assert.match(caddy, /@metrics path \/metrics \/metrics\/\*/);
  assert.match(caddy, /handle @metrics[\s\S]*respond "Not Found" 404/);
  const metricsHandler = caddy.indexOf("handle @metrics");
  const webFallback = caddy.indexOf("\n\thandle {", metricsHandler);
  assert.ok(
    metricsHandler !== -1 && webFallback > metricsHandler,
    "the metrics rejection must precede the catch-all web handler",
  );
});

test("the edge forwards one client address resolved right to left", () => {
  const caddy = read("deploy/helm/weeklyreport/files/Caddyfile");
  assert.match(caddy, /trusted_proxies static \{\$CADDY_TRUSTED_PROXIES\}/);
  assert.match(caddy, /trusted_proxies_strict/);
  assert.doesNotMatch(caddy, /\{remote_host\}/);
  const forwarded = caddy.match(/header_up X-(?:Real-IP|Forwarded-For) \{client_ip\}/g);
  assert.equal(forwarded?.length, 4, "api and web both set both headers");
});

test("the edge keeps the trusted outer forwarded protocol", () => {
  const caddy = read("deploy/helm/weeklyreport/files/Caddyfile");
  assert.doesNotMatch(
    caddy,
    /header_up\s+X-Forwarded-Proto/iu,
    "trusted_proxies handling owns X-Forwarded-Proto; an override replaces the Ingress https with the inner http scheme",
  );
  assert.match(caddy, /trusted_proxies static \{\$CADDY_TRUSTED_PROXIES\}/u);
});

test("the enforcing CSP policy reports violations to the required collector", () => {
  const caddy = read("deploy/helm/weeklyreport/files/Caddyfile");
  assert.match(caddy, /Content-Security-Policy[^\n]*report-uri \{\$CADDY_CSP_REPORT_URI\}/);
  assert.doesNotMatch(caddyReadme, /CADDY_CSP_REPORT_URI=https?:\/\/weeklyreport\.example\.com/u);
});

test("integration environment documents its guarded target boundary", () => {
  assert.match(integrationEnvironment, /Guarded disposable E2E target/u);
  assert.match(
    integrationEnvironment,
    /DATABASE_URL in the process environment[\s\S]*must identify the same loopback database and port as E2E_DATABASE_URL/u,
  );
  assert.match(
    integrationEnvironment,
    /MVP single-database policy[\s\S]*weeklyreport_e2e database on loopback/u,
  );
  assert.doesNotMatch(integrationEnvironment, /^DATABASE_URL=/mu);
});

test("the pre-push hook checks the pushed commits without inherited Git variables", () => {
  const hooks = read("lefthook.yml");
  assert.match(hooks, /unset \$\(git rev-parse --local-env-vars\);/u);
  assert.match(hooks, /pnpm check:push/u);
  assert.match(hooks, /use_stdin: true/u);
});
