// E2E destructive-target contract, owned by the API production sources.
//
// This module lives under apps/api/src (rather than prisma/guards) for one
// load-bearing reason: production API code — the dev-mode reseed router —
// imports the consent/target assertion, and anything it imports is compiled
// into the production Docker image. The prisma/ tooling tree must never land
// in that image (Dockerfile.api hygiene gate forbids guards/operations/seeds
// paths under /app/apps). prisma/guards/destructive-guard.ts re-exports this
// module so existing script and test importers keep working unchanged.
//
// E2E destructive work has one deliberately narrow target contract. Production
// restore is a separate shell entrypoint and does not use this module.
import { isLoopbackHost, parseLoopbackHost } from "./loopback-host.js";

export const E2E_DESTRUCTIVE_CONSENT = "e2e test database only" as const;
export const E2E_DATABASE_NAME = "weeklyreport_e2e" as const;
const E2E_RUNTIME_DATABASE_PATTERN = /^weeklyreport_e2e(?:_lane_[a-o]_test)?$/u;

export interface DestructiveTargetEnv {
  readonly ALLOW_PROD_DESTRUCTIVE?: string;
  readonly DATABASE_URL?: string;
  readonly NODE_ENV?: string;
  readonly PRISMA_USER_CONSENT_FOR_DANGEROUS_AI_ACTION?: string;
}

export interface E2eRuntimeDatabaseIdentity {
  readonly database: string;
  readonly host: string;
  readonly port: string;
}

const DEFAULT_POSTGRES_PORT = "5432";
export const MAX_TCP_PORT = 65_535;
const ASCII_SPACE_CODE = 0x20;
const ASCII_CONTROL_END_CODE = 0x1f;
const ASCII_DELETE_CODE = 0x7f;

const hasControlCharacter = (value: string, lastControlCode: number): boolean => {
  for (const character of value) {
    const code = character.codePointAt(0);
    if (code !== undefined && (code <= lastControlCode || code === ASCII_DELETE_CODE)) return true;
  }
  return false;
};

const maskedUrl = (value: string): string => {
  try {
    const parsed = new URL(value);
    if (parsed.username !== "") parsed.username = "***";
    if (parsed.password !== "") parsed.password = "***";
    parsed.search = "";
    parsed.hash = "";
    return parsed.toString();
  } catch {
    return "<redacted>";
  }
};

const refuse = (scriptName: string, url: string, reason: string): never => {
  throw new Error(
    `[${scriptName}] Refusing E2E/runtime destructive operation on ` +
      `DATABASE_URL=${maskedUrl(url)}. ${reason} ` +
      "ALLOW_PROD_DESTRUCTIVE cannot bypass this guard.",
  );
};

export { isLoopbackHost, parseLoopbackHost };

const rawPortFromBracketedHost = (
  scriptName: string,
  databaseUrl: string,
  hostAndPort: string,
): string | undefined => {
  const closingBracket = hostAndPort.indexOf("]");
  if (closingBracket === -1) {
    return refuse(scriptName, databaseUrl, "DATABASE_URL has an ambiguous IPv6 host or port.");
  }
  const suffix = hostAndPort.slice(closingBracket + 1);
  if (suffix !== "" && !/^:\d+$/u.test(suffix)) {
    return refuse(scriptName, databaseUrl, "DATABASE_URL has an ambiguous IPv6 host or port.");
  }
  return suffix === "" ? undefined : suffix.slice(1);
};

const rawPortFromHostname = (
  scriptName: string,
  databaseUrl: string,
  hostAndPort: string,
): string | undefined => {
  const firstColon = hostAndPort.indexOf(":");
  const lastColon = hostAndPort.lastIndexOf(":");
  if (firstColon !== lastColon) {
    return refuse(scriptName, databaseUrl, "DATABASE_URL IPv6 hosts must use brackets.");
  }
  return firstColon === -1 ? undefined : hostAndPort.slice(firstColon + 1);
};

const rawPortFor = (scriptName: string, databaseUrl: string): string => {
  const schemeEnd = databaseUrl.indexOf("://");
  if (schemeEnd === -1) return DEFAULT_POSTGRES_PORT;
  const authorityStart = schemeEnd + "://".length;
  const pathStart = databaseUrl.indexOf("/", authorityStart);
  const authority = databaseUrl.slice(
    authorityStart,
    pathStart === -1 ? databaseUrl.length : pathStart,
  );
  const hostAndPort = authority.slice(authority.lastIndexOf("@") + 1);
  const rawPort = hostAndPort.startsWith("[")
    ? rawPortFromBracketedHost(scriptName, databaseUrl, hostAndPort)
    : rawPortFromHostname(scriptName, databaseUrl, hostAndPort);

  if (rawPort === undefined) return DEFAULT_POSTGRES_PORT;
  if (!/^[1-9]\d*$/u.test(rawPort)) {
    return refuse(
      scriptName,
      databaseUrl,
      "DATABASE_URL port must be an exact decimal without leading zeroes.",
    );
  }
  return rawPort;
};

const assertRawUrlSyntax = (scriptName: string, databaseUrl: string): void => {
  if (hasControlCharacter(databaseUrl, ASCII_SPACE_CODE))
    refuse(
      scriptName,
      databaseUrl,
      "DATABASE_URL must not contain ASCII whitespace or control characters.",
    );
  if (databaseUrl.includes("?") || databaseUrl.includes("#"))
    refuse(scriptName, databaseUrl, "DATABASE_URL must not contain query or fragment delimiters.");
};

const parseUrl = (scriptName: string, databaseUrl: string): URL => {
  const parsed = URL.parse(databaseUrl);
  if (parsed === null) {
    return refuse(scriptName, databaseUrl, "DATABASE_URL is not a parseable PostgreSQL URL.");
  }
  const pathStart = databaseUrl.indexOf("/", databaseUrl.indexOf("://") + "://".length);
  if (pathStart === -1 || databaseUrl.slice(pathStart) !== parsed.pathname) {
    return refuse(
      scriptName,
      databaseUrl,
      "DATABASE_URL path must be an exact literal segment without normalization.",
    );
  }
  return parsed;
};

const assertPostgresProtocol = (
  scriptName: string,
  databaseUrl: string,
  protocol: string,
): void => {
  if (protocol !== "postgres:" && protocol !== "postgresql:") {
    refuse(scriptName, databaseUrl, "DATABASE_URL must use the postgres or postgresql protocol.");
  }
};

const assertTcpPort = (scriptName: string, databaseUrl: string, port: string): void => {
  const numericPort = Number(port);
  if (
    !/^\d+$/u.test(port) ||
    !Number.isInteger(numericPort) ||
    numericPort < 1 ||
    numericPort > MAX_TCP_PORT
  ) {
    refuse(scriptName, databaseUrl, "DATABASE_URL must use a TCP port from 1 through 65535.");
  }
};

const assertLoopbackHostname = (
  scriptName: string,
  databaseUrl: string,
  hostname: string,
): void => {
  if (!hostname || !isLoopbackHost(hostname)) {
    refuse(
      scriptName,
      databaseUrl,
      `DATABASE_URL host "${hostname || "<empty>"}" is not loopback.`,
    );
  }
};

const decodedPathSegment = (segment: string): string | null => {
  try {
    return decodeURIComponent(segment);
  } catch {
    return null;
  }
};

const exactDatabaseName = (scriptName: string, databaseUrl: string, pathname: string): string => {
  const database = decodedPathSegment(pathname.slice(1));
  if (database === null) {
    return refuse(scriptName, databaseUrl, "DATABASE_URL database path is not safely encoded.");
  }
  if (pathname !== `/${database}`) {
    return refuse(
      scriptName,
      databaseUrl,
      "DATABASE_URL database name must be an exact, unencoded path segment.",
    );
  }
  return database;
};

interface DatabaseNameCheck {
  readonly pathname: string;
  readonly database: string;
  readonly allowAnyDatabase: boolean;
}

const assertAllowedDatabaseName = (
  scriptName: string,
  databaseUrl: string,
  { pathname, database, allowAnyDatabase }: DatabaseNameCheck,
): void => {
  if (
    pathname === "" ||
    !/^\/[^/]+$/u.test(pathname) ||
    database.includes("/") ||
    hasControlCharacter(database, ASCII_CONTROL_END_CODE) ||
    (!allowAnyDatabase && !E2E_RUNTIME_DATABASE_PATTERN.test(database))
  ) {
    refuse(
      scriptName,
      databaseUrl,
      `database name "${database || "<empty>"}" is not one of ` +
        `"${E2E_DATABASE_NAME}" or weeklyreport_e2e_lane_[a-o]_test.`,
    );
  }
};

const parseDatabaseTarget = (
  scriptName: string,
  databaseUrl: string,
  allowAnyDatabase = false,
): E2eRuntimeDatabaseIdentity => {
  assertRawUrlSyntax(scriptName, databaseUrl);
  const port = rawPortFor(scriptName, databaseUrl);
  const parsed = parseUrl(scriptName, databaseUrl);
  assertPostgresProtocol(scriptName, databaseUrl, parsed.protocol);
  assertTcpPort(scriptName, databaseUrl, port);
  assertLoopbackHostname(scriptName, databaseUrl, parsed.hostname);
  const database = exactDatabaseName(scriptName, databaseUrl, parsed.pathname);
  assertAllowedDatabaseName(scriptName, databaseUrl, {
    pathname: parsed.pathname,
    database,
    allowAnyDatabase,
  });

  return {
    database,
    host: parsed.hostname,
    port,
  };
};

/** Compare exact local PostgreSQL targets without comparing credentials. */
export const sameLocalPostgresDatabaseTarget = (
  scriptName: string,
  leftUrl: string,
  rightUrl: string,
): boolean => {
  const left = parseDatabaseTarget(scriptName, leftUrl, true);
  const right = parseDatabaseTarget(scriptName, rightUrl, true);
  return left.database === right.database && left.port === right.port && left.host === right.host;
};

/**
 * Parse and validate the exact disposable E2E/runtime database target.
 * Parsing has no database, Redis, process, or filesystem side effects.
 */
export function parseE2eRuntimeDatabaseTarget(
  scriptName: string,
  databaseUrl: string,
): E2eRuntimeDatabaseIdentity {
  return parseDatabaseTarget(scriptName, databaseUrl);
}

/** Assert the exact disposable target without authorizing a mutation. */
function assertE2eRuntimeDatabaseTarget(
  scriptName: string,
  databaseUrl: string | undefined,
  env: DestructiveTargetEnv = process.env,
): void {
  if (env.NODE_ENV?.toLowerCase() === "production") {
    throw new Error(
      `[${scriptName}] Refusing E2E/runtime destructive operation: ` + "NODE_ENV=production.",
    );
  }

  const url = databaseUrl ?? "";
  if (!url) {
    throw new Error(
      `[${scriptName}] Refusing E2E/runtime destructive operation: ` + "DATABASE_URL not set.",
    );
  }

  parseDatabaseTarget(scriptName, url);
}

/**
 * Assert the exact target and operator consent before the first destructive
 * primitive. Call this immediately before Prisma, pg, CREATE DATABASE, reset,
 * seed, cleanup, or child-process execution.
 */
export function assertE2eRuntimeDestructiveTarget(
  scriptName: string,
  databaseUrl: string | undefined,
  env: DestructiveTargetEnv = process.env,
): void {
  if (env.PRISMA_USER_CONSENT_FOR_DANGEROUS_AI_ACTION !== E2E_DESTRUCTIVE_CONSENT) {
    throw new Error(
      `[${scriptName}] Refusing E2E/runtime destructive operation: ` +
        "PRISMA_USER_CONSENT_FOR_DANGEROUS_AI_ACTION must equal " +
        `"${E2E_DESTRUCTIVE_CONSENT}" exactly.`,
    );
  }
  assertE2eRuntimeDatabaseTarget(scriptName, databaseUrl, env);
}

/** Assert process DATABASE_URL before a direct destructive seed/script. */
export function assertE2eRuntimeDestructive(
  scriptName: string,
  env: DestructiveTargetEnv = process.env,
): void {
  assertE2eRuntimeDestructiveTarget(scriptName, env.DATABASE_URL, env);
}
