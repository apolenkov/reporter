import { Module } from "@nestjs/common";

import { ConfigModule } from "../../infrastructure/config/config.module.js";
import { APP_LOGGER } from "../../lib/audit-logger.js";
import type { AppLogger } from "../../lib/logger/logger.js";
import { AnalyticsCache, AnalyticsModule } from "../analytics/index.js";
import {
  PUBLICATION_EFFECTS,
  PUBLICATION_REPOSITORY,
  type PublicationEffects,
  type PublicationRepository,
  PublicationService,
} from "./application/publication.service";
import {
  PUBLICATION_TELEMETRY,
  type PublicationTelemetry,
} from "./application/publication-telemetry.port.js";
import { PublicationPrismaRepository } from "./infrastructure/publication.prisma-repository";
import { PublicationPrometheusTelemetry } from "./infrastructure/publication-prometheus-telemetry.adapter.js";

@Module({
  imports: [AnalyticsModule, ConfigModule],
  providers: [
    { provide: PUBLICATION_REPOSITORY, useClass: PublicationPrismaRepository },
    PublicationPrometheusTelemetry,
    {
      provide: PUBLICATION_TELEMETRY,
      useExisting: PublicationPrometheusTelemetry,
    },
    {
      provide: PUBLICATION_EFFECTS,
      useFactory: (
        analyticsCache: Pick<AnalyticsCache, "invalidateAll">,
        telemetry: PublicationTelemetry,
      ): PublicationEffects => ({
        invalidateAnalyticsCache: () => analyticsCache.invalidateAll(),
        telemetry,
      }),
      inject: [AnalyticsCache, PUBLICATION_TELEMETRY],
    },
    {
      provide: PublicationService,
      useFactory: (repo: PublicationRepository, logger: AppLogger, effects: PublicationEffects) =>
        new PublicationService(repo, logger.child({ service: "PublicationService" }), effects),
      inject: [PUBLICATION_REPOSITORY, APP_LOGGER, PUBLICATION_EFFECTS],
    },
  ],
  exports: [PublicationService],
})
export class PublicationModule {}
