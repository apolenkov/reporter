import { describe, expect, it, vi } from "vitest";

import { createNullLogger } from "../../lib/logger/logger";
import {
  createInMemoryRepository,
  leadAlphaId,
  makeSection,
  sourceAlpha,
  sourceReportId,
  targetReportId,
} from "./carry-over.contract.fixtures";
import { CarryOverDomainError, CarryOverService } from "./carry-over-2/carry-over.service";

describe("CarryOverService — contract tests", () => {
  it("rejects carry-over when a matched target section is submitted (no write)", async () => {
    // makeSection defaults status to "submitted"; the period stays editable so
    // the guard reaches the section-status check.
    const submittedTarget = makeSection({
      reportSectionId: crypto.randomUUID(),
      reportId: targetReportId,
      authorId: leadAlphaId,
      authorName: "Lead Alpha",
      items: [],
      decisions: [],
    });
    const repo = createInMemoryRepository({
      sourceSections: [sourceAlpha],
      targetSections: [submittedTarget],
    });
    const saveSpy = vi.spyOn(repo, "saveCarryOver");
    const service = new CarryOverService(repo, createNullLogger());

    await expect(service.executeCarryOver(sourceReportId, targetReportId)).rejects.toThrow(
      CarryOverDomainError,
    );
    expect(saveSpy).not.toHaveBeenCalled();
  });
});
