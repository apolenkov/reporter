import { MODULE_METADATA } from "@nestjs/common/constants.js";
import type { AssembledReport } from "@weeklyreport/shared";
import { describe, expect, it, vi } from "vitest";

import { APP_LOGGER } from "../../lib/audit-logger.js";
import { type AppLogger, createNullLogger } from "../../lib/logger/logger.js";
import { AnalyticsCache } from "../analytics/index.js";
import {
  PUBLICATION_EFFECTS,
  PUBLICATION_REPOSITORY,
  type PublicationEffects,
  type PublicationRepository,
  PublicationService,
} from "./application/publication.service.js";
import {
  NOOP_PUBLICATION_TELEMETRY,
  PUBLICATION_TELEMETRY,
  type PublicationTelemetry,
} from "./application/publication-telemetry.port.js";
import { PublicationModule } from "./publication.module.js";

const reportId = "22222222-2222-4222-8222-222222222222";

interface FactoryProvider<Args extends unknown[], Value> {
  provide: unknown;
  // Nest passes the injected dependencies positionally, in `inject` order.
  useFactory: (...deps: Args) => Value;
  inject: unknown[];
}

function isFactoryProvider<Args extends unknown[], Value>(
  entry: unknown,
  token: unknown,
): entry is FactoryProvider<Args, Value> {
  if (typeof entry !== "object" || entry === null) {
    return false;
  }
  if (!("provide" in entry) || !("useFactory" in entry) || !("inject" in entry)) {
    return false;
  }
  return entry.provide === token && typeof entry.useFactory === "function";
}

// Read provider metadata directly so the test pins the exact factory and
// injection order without booting unrelated PublicationModule dependencies.
function resolveFactory<Args extends unknown[], Value>(
  token: unknown,
): FactoryProvider<Args, Value> {
  const providers = Reflect.getMetadata(MODULE_METADATA.PROVIDERS, PublicationModule) as unknown[];
  const provider = providers.find((entry): entry is FactoryProvider<Args, Value> =>
    isFactoryProvider<Args, Value>(entry, token),
  );
  if (!provider) {
    const name = typeof token === "function" ? token.name : String(token);
    throw new Error(`PublicationModule is missing a useFactory provider for ${name}`);
  }
  return provider;
}

const draftReport: AssembledReport = {
  reportId,
  periodStart: new Date("2026-04-06T00:00:00.000Z"),
  periodEnd: new Date("2026-04-12T23:59:59.000Z"),
  deadline: new Date("2026-04-10T15:00:00.000Z"),
  status: "draft",
  publishedAt: null,
  publishedById: null,
  publishedByName: null,
  portfolioOverview: {
    status: "green",
    totals: { green: 0, yellow: 0, red: 0 },
  },
  sections: [],
};

describe("PublicationModule wiring", () => {
  it("wires invalidateAnalyticsCache to AnalyticsCache.invalidateAll", async () => {
    const effectsProvider = resolveFactory<
      [Pick<AnalyticsCache, "invalidateAll">, PublicationTelemetry],
      PublicationEffects
    >(PUBLICATION_EFFECTS);
    const provider = resolveFactory<
      [PublicationRepository, AppLogger, PublicationEffects],
      PublicationService
    >(PublicationService);
    expect(effectsProvider.inject).toEqual([AnalyticsCache, PUBLICATION_TELEMETRY]);
    expect(provider.inject).toEqual([PUBLICATION_REPOSITORY, APP_LOGGER, PUBLICATION_EFFECTS]);

    const invalidateAll = vi.fn(() => Promise.resolve());
    const mockCache = { invalidateAll };
    const repository: PublicationRepository = {
      getAssembledPreview: () => {
        throw new Error("Unexpected preview read in an internal publication test");
      },
      getAssembledReport: () => Promise.resolve(structuredClone(draftReport)),
      saveAutoPublishedReport: (nextReport) =>
        Promise.resolve({
          published: true as const,
          wasAlreadyPublished: false,
          report: structuredClone(nextReport),
        }),
    };

    const effects = effectsProvider.useFactory(mockCache, NOOP_PUBLICATION_TELEMETRY);
    const service = provider.useFactory(repository, createNullLogger(), effects);

    await service.publishAuto(reportId, new Date("2026-04-10T18:00:00.000Z"));

    expect(invalidateAll).toHaveBeenCalledTimes(1);
  });
});
