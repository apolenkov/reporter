import type { INestApplication } from "@nestjs/common";
import cookieParser from "cookie-parser";
import express, { type RequestHandler } from "express";
import helmet from "helmet";
import { ClsMiddleware } from "nestjs-cls";

import type { EnvConfig } from "../../infrastructure/config/env.schema";
import {
  CLIENT_LOGS_JSON_LIMIT,
  mountClientLogsIngress,
} from "../../infrastructure/http/ingress-limits";
import { CorrelationIdMiddleware } from "../../infrastructure/middleware/correlation-id.middleware";
import { createRateLimits } from "../../infrastructure/throttler/rate-limit.middleware";
import type { AppLogger } from "../../lib/logger/logger";
import { createClientLogsHandler } from "./client-logs-handler";
import { resolveAllowedOrigins } from "./cors-origins";
import { CLIENT_LOGS_ROUTE, createHttpAccessLog } from "./http-access-log";

// The limiters the caller still has to mount itself, on ingress surfaces that
// are only reachable once the Express instance and the tRPC router exist.
export interface DeferredIngressLimiters {
  readonly authLimiter: RequestHandler;
  readonly renewLimiter: RequestHandler;
  readonly trpcLimiter: RequestHandler;
  readonly vitalsLimiter: RequestHandler;
  readonly feedbackLimiter: RequestHandler;
  readonly shutdownRateLimitStore: () => Promise<void>;
}

export interface BootstrapContext {
  app: INestApplication;
  env: EnvConfig;
  logger: AppLogger;
}

function applyRequestMiddleware(app: INestApplication): void {
  app.use(helmet());
  app.use(cookieParser());

  // Must run here, not NestModule.configure: MiddlewareConsumer skips raw Express
  // handlers (/trpc, SAML), so without this CLS would fall back to 'no-context'.
  app.use(new ClsMiddleware({ generateId: false, saveReq: false }).use);
  const correlationIdMiddleware = app.get(CorrelationIdMiddleware);
  app.use(correlationIdMiddleware.use.bind(correlationIdMiddleware));
}

function enableConfiguredCors({ app, env, logger }: BootstrapContext): void {
  const allowedOrigins = resolveAllowedOrigins(env);
  logger.info("cors origins configured", {
    phase: "cors",
    count: allowedOrigins.length,
    origins: allowedOrigins,
  });
  app.enableCors({ origin: allowedOrigins, credentials: true });
}

function mountClientLogsForwarder(
  { app, env, logger }: BootstrapContext,
  limiter: RequestHandler,
): void {
  const clientLogsEnabled = env.NODE_ENV === "development" || env.CLIENT_LOG_FORWARDING === "true";
  // `trust proxy: 1` (set by the caller) makes req.ip the real client, so the
  // limiter keys per client, not per proxy hop; mount order lives in the helper.
  mountClientLogsIngress(app, CLIENT_LOGS_ROUTE, {
    limiter,
    jsonParser: express.json({ limit: CLIENT_LOGS_JSON_LIMIT }),
    handler: createClientLogsHandler({ logger, enabled: clientLogsEnabled }),
  });
}

export async function configureHttpPipeline(
  deps: BootstrapContext,
): Promise<DeferredIngressLimiters> {
  const { app, env, logger } = deps;

  applyRequestMiddleware(app);
  enableConfiguredCors(deps);
  app.use(createHttpAccessLog(logger));

  // Per-IP limiters for every public ingress surface. Built once here so the
  // client-logs forwarder below is guarded ahead of its terminating handler.
  const { clientLogsLimiter, ...deferredLimiters } = await createRateLimits({
    logger,
    isTest: env.NODE_ENV === "test" || env.AUTH_DEV_MODE,
    env,
  });
  mountClientLogsForwarder(deps, clientLogsLimiter);

  return deferredLimiters;
}
