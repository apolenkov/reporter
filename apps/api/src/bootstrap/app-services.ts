import type { INestApplication } from "@nestjs/common";

import { QueueRegistry } from "../infrastructure/bullmq/pdf-export/queue-registry.js";
import type { EnvConfig } from "../infrastructure/config/env.schema";
import { PrismaService } from "../infrastructure/prisma/prisma.service";
import type { AppRouter } from "../infrastructure/trpc/trpc/trpc.router";
import type { AppLogger } from "../lib/logger/logger";
import type { AutoCarryOverOutcome } from "../modules/carry-over/index.js";
import { PdfExportService } from "../modules/pdf-export/index.js";
import { buildAppRouter } from "./app-router";
import { createAutoCarryOver } from "./auto-carry-over/auto-carry-over";
import { createBootstrapJobsService } from "./auto-carry-over/jobs-service";

// The cross-cutting singletons every ingress surface needs, assembled once so
// the queue handles and the carry-over closure have exactly one owner.
export function createAppServices(deps: {
  app: INestApplication;
  env: EnvConfig;
  logger: AppLogger;
}): {
  prisma: PrismaService;
  autoCarryOver: (targetReportId: string) => Promise<AutoCarryOverOutcome>;
  appRouter: AppRouter;
} {
  const { app, env, logger } = deps;

  const queueRegistry = app.get(QueueRegistry);

  const prisma = app.get(PrismaService);

  const jobsService = createBootstrapJobsService({
    queueRegistry,
    prisma,
    logger,
    pdfExportService: app.get(PdfExportService),
  });

  const autoCarryOver = createAutoCarryOver({ app, prisma, logger });

  const appRouter = buildAppRouter({
    app,
    prisma,
    env,
    autoCarryOver,
    jobsService,
  });

  return { prisma, autoCarryOver, appRouter };
}
