import type { OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { Inject, Injectable, Logger } from "@nestjs/common";
import { PrismaPg } from "@prisma/adapter-pg";
import { type Prisma, PrismaClient } from "@prisma/client";
import pg from "pg";

import { ENV_CONFIG } from "../config/config.module.js";
import type { EnvConfig } from "../config/env.schema.js";

const SLOW_QUERY_MS = 100;

function prismaEventDiagnostic(level: "warn" | "error", event: Prisma.LogEvent): string {
  // LogEvent has no structured error code. Neither message nor arbitrary
  // target strings are safe: retain only recognized engine classifications.
  const target =
    event.target === "ClientEngine" || event.target === "RemoteExecutor" ? event.target : "unknown";
  const phase = `prisma.${level}`;
  return `prisma: ${JSON.stringify({ phase, target })}`;
}

// All three DB_POOL_* values are required by env.schema so the resolved pool
// configuration is explicit in every environment.

interface ResolvedPoolConfig {
  readonly max: number;
  readonly idleTimeoutMillis: number;
  readonly connectionTimeoutMillis: number;
}

// Prisma derives `$on`'s accepted events from the constructor `log` option's
// type; declaring it on the base-class instantiation keeps the callbacks typed
// (QueryEvent/LogEvent) without a structural cast. `adapter` is listed so the
// constructor's Subset guard keeps accepting it.
interface PrismaLogOptions {
  log: Prisma.LogDefinition[];
  adapter: PrismaPg;
}

function resolvePoolConfig(env: EnvConfig): ResolvedPoolConfig {
  return {
    max: env.DB_POOL_MAX,
    idleTimeoutMillis: env.DB_POOL_IDLE_TIMEOUT_MS,
    connectionTimeoutMillis: env.DB_POOL_CONNECTION_TIMEOUT_MS,
  };
}

@Injectable()
export class PrismaService
  extends PrismaClient<PrismaLogOptions>
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(PrismaService.name);
  private readonly pool: pg.Pool;
  private readonly poolConfig: ResolvedPoolConfig;

  constructor(@Inject(ENV_CONFIG) private readonly env: EnvConfig) {
    const poolConfig = resolvePoolConfig(env);
    const pool = new pg.Pool({
      connectionString: env.DATABASE_URL,
      ...poolConfig,
    });
    const adapter = new PrismaPg(pool);

    // log:'query' emits a runtime event per SQL; gated to debug-level
    // emission below so info-level prod stays quiet. warn/error come
    // through unconditionally — they're rare and important.
    super({
      adapter,
      log: [
        { level: "query", emit: "event" },
        { level: "warn", emit: "event" },
        { level: "error", emit: "event" },
      ],
    });
    this.pool = pool;
    this.poolConfig = poolConfig;

    // Unhandled pg pool `error` crashes the process; logger takes one string arg.
    pool.on("error", (err: Error) => {
      this.logger.error(
        `pg pool error ${JSON.stringify({ phase: "pg.pool.error", message: err.message })}`,
      );
    });
  }

  async onModuleInit(): Promise<void> {
    const debugEnabled = this.env.LOG_LEVEL === "debug";

    // Prisma types each $on event: "query" yields QueryEvent, warn/error yield
    // LogEvent, so the callbacks are adapter-typed without any structural cast.
    this.$on("query", (e) => {
      if (e.duration >= SLOW_QUERY_MS) {
        this.logger.warn(
          `slow query ${JSON.stringify({ phase: "db.query", durationMs: e.duration, query: e.query })}`,
        );
      } else if (debugEnabled) {
        this.logger.debug(`query (${e.duration}ms): ${e.query}`);
      }
    });

    this.$on("warn", (e) => {
      this.logger.warn(prismaEventDiagnostic("warn", e));
    });

    this.$on("error", (e) => {
      this.logger.error(prismaEventDiagnostic("error", e));
    });

    await this.$connect();
    // Emit the resolved pool config on one line so operators can grep a single
    // entry to confirm the size/timeouts pg actually received at boot.
    this.logger.log(
      `Database connection established ${JSON.stringify({ phase: "pg.pool.config", ...this.poolConfig })}`,
    );
  }

  async onModuleDestroy(): Promise<void> {
    this.logger.log("Shutting down Prisma...");
    // $disconnect and the owned pool end are independent teardown steps: a
    // failing disconnect must not strand the pool, and a failing end must not
    // hide the disconnect error — attempt both, then propagate. The wrapper
    // keeps a (pathological) `reject(undefined)` distinct from success.
    const disconnectFailure = await this.$disconnect().then(
      () => null,
      (error: unknown) => ({ error }),
    );
    const endFailure = await this.pool.end().then(
      () => {
        this.logger.log("Database connection closed");
        return null;
      },
      (error: unknown) => ({ error }),
    );
    if (disconnectFailure !== null && endFailure !== null) {
      throw new AggregateError(
        [disconnectFailure.error, endFailure.error],
        "prisma disconnect and pool end both failed",
      );
    }
    if (disconnectFailure !== null) throw disconnectFailure.error;
    if (endFailure !== null) throw endFailure.error;
  }
}
