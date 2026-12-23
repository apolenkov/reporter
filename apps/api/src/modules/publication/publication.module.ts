import { Module } from "@nestjs/common";

import { ConfigModule } from "../../infrastructure/config/config.module.js";
import { APP_LOGGER } from "../../lib/audit-logger.js";
import type { AppLogger } from "../../lib/logger/logger.js";
import { AnalyticsCache, AnalyticsModule } from "../analytics/index.js";
import {
  PUBLICATION_REPOSITORY,
  type PublicationRepository,
  PublicationService,
} from "./application/publication.service";
import {
  PUBLICATION_TELEMETRY,
  type PublicationTelemetry,
} from "./application/publication-telemetry.port.js";
import { PublicationPrismaRepository } from "./infrastructure/publication.prisma-repository";
import { PublicationPrometheusTelemetry } from "./infrastructure/publication-prometheus-telemetry.adapter.js";

// Nest calls `useFactory` with one positional argument per injected token, so
// the factory takes the injected dependencies as one named tuple instead of
// four parameters. The test mirrors this shape to call the same factory.
export type PublicationServiceFactoryArgs = [
  repo: PublicationRepository,
  analyticsCache: Pick<AnalyticsCache, "invalidateAll">,
  telemetry: PublicationTelemetry,
  logger: AppLogger,
];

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
      provide: PublicationService,
      useFactory: (...deps: PublicationServiceFactoryArgs) => {
        const [repo, analyticsCache, telemetry, logger] = deps;
        return new PublicationService(repo, logger.child({ service: "PublicationService" }), {
          invalidateAnalyticsCache: () => analyticsCache.invalidateAll(),
          telemetry,
        });
      },
      inject: [PUBLICATION_REPOSITORY, AnalyticsCache, PUBLICATION_TELEMETRY, APP_LOGGER],
    },
  ],
  exports: [PublicationService],
})
export class PublicationModule {}
