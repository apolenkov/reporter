import { QueueRegistry } from "../infrastructure/bullmq/pdf-export/queue-registry.js";
import { PrismaService } from "../infrastructure/prisma/prisma.service";
import type { AppRouter } from "../infrastructure/trpc/trpc/trpc.router";
import type { AutoCarryOverOutcome } from "../modules/carry-over/index.js";
import { PdfExportService } from "../modules/pdf-export/index.js";
import { buildAppRouter } from "./app-router";
import { createAutoCarryOver } from "./auto-carry-over/auto-carry-over";
import type { BootstrapContext } from "./auto-carry-over/http-pipeline";
import { createBootstrapJobsService } from "./auto-carry-over/jobs-service";

interface AppServices {
  prisma: PrismaService;
  autoCarryOver: (targetReportId: string) => Promise<AutoCarryOverOutcome>;
  appRouter: AppRouter;
}

// The cross-cutting singletons every ingress surface needs, assembled once so
// the queue handles and the carry-over closure have exactly one owner.
export function createAppServices(deps: BootstrapContext): AppServices {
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
