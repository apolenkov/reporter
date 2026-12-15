import { Module } from "@nestjs/common";

import { ConfigModule } from "../../../infrastructure/config/config.module.js";
import { APP_LOGGER } from "../../../lib/audit-logger.js";
import type { AppLogger } from "../../../lib/logger/logger.js";
import { CarryOverService } from "../carry-over-2/carry-over.service";
import { CarryOverPrismaRepository } from "./carry-over.prisma-repository";

@Module({
  imports: [ConfigModule],
  providers: [
    CarryOverPrismaRepository,
    {
      provide: CarryOverService,
      useFactory: (repo: CarryOverPrismaRepository, logger: AppLogger) =>
        new CarryOverService(repo, logger),
      inject: [CarryOverPrismaRepository, APP_LOGGER],
    },
  ],
  // The repository is exported for the auto-carry-over wiring (PeriodModule's
  // scheduler factory and the composition root both build orchestrator deps
  // from it directly).
  exports: [CarryOverService, CarryOverPrismaRepository],
})
export class CarryOverModule {}
