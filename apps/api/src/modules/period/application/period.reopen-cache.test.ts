import { describe, expect, it, vi } from "vitest";

import { createNullLogger } from "../../../lib/logger.js";
import {
  createSpyRepository,
  headSession,
  noGatingReopenPolicy,
  reportId,
} from "./__tests__/period-service-harness.js";
import { PeriodService } from "./period.service.js";
import { NOOP_PERIOD_TELEMETRY } from "./period-telemetry.port.js";

describe("reopening with unavailable analytics cache", () => {
  it.each([false, true])(
    "returns the committed result when logging fails=%s",
    async (loggerFails) => {
      const repo = createSpyRepository(
        new Map([
          [
            reportId,
            {
              id: reportId,
              status: "published",
              periodStatus: "published",
              publishedAt: new Date(),
            },
          ],
        ]),
      );
      const logger = createNullLogger();
      const warning = vi.spyOn(logger, "warn").mockImplementation(() => {
        if (loggerFails) throw new Error("logger unavailable");
      });
      const invalidateAll = vi
        .fn()
        .mockRejectedValue(new Error("cache unavailable"));
      const service = new PeriodService(
        repo,
        { invalidateAll },
        { getSettings: noGatingReopenPolicy },
        NOOP_PERIOD_TELEMETRY,
        logger,
      );
      await expect(
        service.reopenPeriod(reportId, headSession),
      ).resolves.toEqual({ success: true, reportId });
      expect(repo.reopenPeriod).toHaveBeenCalledOnce();
      expect(invalidateAll).toHaveBeenCalledOnce();
      expect(warning).toHaveBeenCalledWith("reopen side-effect failed", {
        error: "cache unavailable",
      });
    },
  );
});
