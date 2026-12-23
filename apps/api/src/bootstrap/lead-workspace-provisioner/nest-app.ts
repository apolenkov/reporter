import type { INestApplication, NestApplicationOptions } from "@nestjs/common";
import { HttpAdapterHost, NestFactory } from "@nestjs/core";
import type { Plain } from "@weeklyreport/shared";

import { AppModule } from "../../app.module";
import type { EnvConfig } from "../../infrastructure/config/env.schema";
import { SentryExceptionFilter } from "../../infrastructure/filters/sentry-exception.filter";
import type { OtelBootstrapResult } from "../../infrastructure/otel/otel.bootstrap";
import { APP_LOGGER } from "../../lib/audit-logger";
import type { AppLogger } from "../../lib/logger/logger";
import { createAppLogger } from "../../lib/logger/logger";
import { NestAppLoggerAdapter } from "../../lib/logger/nest-app-logger.adapter";
import { logOtelDecision } from "./otel-decision-log";

export interface ContainerApp {
  app: INestApplication;
  logger: AppLogger;
}

async function startContainer(
  nestLoggerAdapter: NestAppLoggerAdapter,
  otelDecision: OtelBootstrapResult,
): Promise<ContainerApp> {
  // @nestjs/common types the create() options through a context class;
  // route the literal through the Plain mapped face (like the CLS options in
  // app.module.ts) so every property — the logger adapter included — stays
  // checked at its declaration instead of being erased by a double cast.
  // abortOnError:false — a provider init failure must reject this promise
  // so the bootstrap failure boundary owns the exit, not process.abort.
  const appOptions: Plain<NestApplicationOptions> = {
    logger: nestLoggerAdapter,
    abortOnError: false,
  };
  const app = await NestFactory.create(AppModule, appOptions);

  const { httpAdapter } = app.get(HttpAdapterHost);
  app.useGlobalFilters(new SentryExceptionFilter(httpAdapter));

  const logger = app.get<AppLogger>(APP_LOGGER);

  nestLoggerAdapter.setLogger(logger);
  logger.info("bootstrap started");
  logOtelDecision(logger, otelDecision);

  return { app, logger };
}

// The pre-bootstrap logger has no CLS yet, so it is routed through
// NestAppLoggerAdapter and swapped for the container-resolved AppLogger as soon
// as the app exists — one file sink, never a second concurrent writer.
export async function createNestApp(deps: {
  env: EnvConfig;
  otelDecision: OtelBootstrapResult;
}): Promise<ContainerApp> {
  const { env, otelDecision } = deps;

  const preBootLogger = createAppLogger({
    service: "weeklyreport-api",
    minLevel: env.LOG_LEVEL,
    logDir: env.LOG_DIR,
  });
  const nestLoggerAdapter = new NestAppLoggerAdapter(preBootLogger);

  preBootLogger.info("bootstrap starting");

  try {
    return await startContainer(nestLoggerAdapter, otelDecision);
  } catch (error) {
    // The container logger never took over — flush the pre-boot logger once
    // so its buffered file sink is not lost with the failed startup.
    await preBootLogger.flush?.().catch(() => undefined);
    throw error;
  }
}
