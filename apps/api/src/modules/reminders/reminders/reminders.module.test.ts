import "reflect-metadata";

import type { Provider } from "@nestjs/common";
import { MODULE_METADATA } from "@nestjs/common/constants.js";
import { Test } from "@nestjs/testing";
import type { Plain } from "@weeklyreport/shared";
import { ClsModule, type ClsModuleOptions } from "nestjs-cls";
import { describe, expect, it } from "vitest";

import { ENV_CONFIG } from "../../../infrastructure/config/config.module.js";
import { metricsRegistry } from "../../../infrastructure/metrics/metrics.registry.js";
import { APP_LOGGER } from "../../../lib/audit-logger.js";
import { createNullLogger } from "../../../lib/logger/logger.js";
import { OrganizationService } from "../../organization/index.js";
import { RemindersPrismaRepository } from "../reminders-2/reminders.prisma-repository.js";
import { RemindersService } from "../reminders-2/reminders.service.js";
import { unusedRemindersRepositoryStubs } from "../tests/reminders-scope.repository-stub.js";
import { RemindersModule } from "./reminders.module.js";
import { REMINDERS_ENQUEUER, REMINDERS_TELEMETRY } from "./reminders.ports.js";

function createModule(withTelemetry = true) {
  // nestjs-cls types its options as classes; keep them as checked data.
  const clsRootOptions: Plain<ClsModuleOptions> = { global: true };
  // Resolve the production providers with fake database/queue dependencies.
  const providers = (
    Reflect.getMetadata(MODULE_METADATA.PROVIDERS, RemindersModule) as Provider[]
  ).filter(
    (provider) =>
      provider === RemindersService ||
      (typeof provider === "object" && withTelemetry && provider.provide === REMINDERS_TELEMETRY),
  );
  return Test.createTestingModule({
    imports: [ClsModule.forRoot(clsRootOptions)],
    providers: [
      ...providers,
      {
        provide: RemindersPrismaRepository,
        useValue: {
          ...unusedRemindersRepositoryStubs(),
          markStuckSendingUncertain: () => Promise.resolve(2),
        },
      },
      { provide: APP_LOGGER, useValue: createNullLogger() },
      { provide: REMINDERS_ENQUEUER, useValue: {} },
      { provide: OrganizationService, useValue: {} },
      { provide: ENV_CONFIG, useValue: {} },
    ],
  });
}

describe("RemindersModule telemetry wiring", () => {
  it("records reconciled deliveries through the production telemetry factory", async () => {
    const moduleRef = await createModule().compile();
    metricsRegistry.resetMetrics();
    try {
      const service = moduleRef.get(RemindersService);
      await service.reconcileStuckSendingExecutions(new Date("2026-09-29T12:00:00.000Z"));

      expect(await metricsRegistry.metrics()).toContain("cr_reminder_delivery_uncertain_total 2");
    } finally {
      metricsRegistry.resetMetrics();
      await moduleRef.close();
    }
  });

  it("refuses to construct the production service without its telemetry provider", async () => {
    await expect(createModule(false).compile()).rejects.toThrow("RemindersTelemetry");
  });
});
