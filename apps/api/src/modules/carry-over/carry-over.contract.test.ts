import type { ReportSectionReadModel } from "@weeklyreport/shared";
import { describe, expect, it, vi } from "vitest";

import { createNullLogger } from "../../lib/logger";
import { expectDefined } from "../../test-utils/expect-defined.js";
import {
  createInMemoryRepository,
  leadAlphaId,
  makeSection,
  makeTargetSection,
  projectAlphaId,
  sourceAlpha,
  sourceBeta,
  sourceGamma,
  sourceReportId,
  targetReportId,
} from "./carry-over.contract.fixtures.js";
import { CarryOverDomainError, CarryOverService } from "./carry-over.service";

describe("CarryOverService — contract tests", () => {
  it("throws when source === target report", async () => {
    const repo = createInMemoryRepository({
      sourceSections: [sourceAlpha],
      targetSections: [makeTargetSection(sourceAlpha)],
    });
    const service = new CarryOverService(repo, createNullLogger());

    await expect(
      service.executeCarryOver(sourceReportId, sourceReportId),
    ).rejects.toThrow(CarryOverDomainError);

    await expect(
      service.executeCarryOver(sourceReportId, sourceReportId),
    ).rejects.toThrow(
      "Carry-over requires different source and target reports.",
    );
  });

  it("throws when no source sections", async () => {
    const repo = createInMemoryRepository({
      sourceSections: [],
      targetSections: [makeTargetSection(sourceAlpha)],
    });
    const service = new CarryOverService(repo, createNullLogger());

    await expect(
      service.executeCarryOver(sourceReportId, targetReportId),
    ).rejects.toThrow(CarryOverDomainError);

    await expect(
      service.executeCarryOver(sourceReportId, targetReportId),
    ).rejects.toThrow("Carry-over requires both source and target sections.");
  });

  it("throws when no target sections", async () => {
    const repo = createInMemoryRepository({
      sourceSections: [sourceAlpha],
      targetSections: [],
    });
    const service = new CarryOverService(repo, createNullLogger());

    await expect(
      service.executeCarryOver(sourceReportId, targetReportId),
    ).rejects.toThrow(CarryOverDomainError);

    await expect(
      service.executeCarryOver(sourceReportId, targetReportId),
    ).rejects.toThrow("Carry-over requires both source and target sections.");
  });

  it("carries `next` items as `current` with carriedOver=true", async () => {
    const target = makeTargetSection(sourceAlpha);
    const repo = createInMemoryRepository({
      sourceSections: [sourceAlpha],
      targetSections: [target],
    });
    const service = new CarryOverService(repo, createNullLogger());

    const result = await service.executeCarryOver(
      sourceReportId,
      targetReportId,
    );

    // sourceAlpha has 1 eligible next item (non-carried-over)
    const carriedItems = result.targetSection.items.filter(
      (i) => i.carriedOver,
    );
    expect(carriedItems).toHaveLength(1);
    expect(expectDefined(carriedItems[0]).text).toBe(
      "Alpha next item — should carry",
    );
    expect(expectDefined(carriedItems[0]).type).toBe("current");
    expect(expectDefined(carriedItems[0]).carriedOver).toBe(true);
  });

  it("does NOT carry `current` items", async () => {
    // sourceAlpha has a current item: "Alpha current item — should NOT carry"
    const target = makeTargetSection(sourceAlpha);
    const repo = createInMemoryRepository({
      sourceSections: [sourceAlpha],
      targetSections: [target],
    });
    const service = new CarryOverService(repo, createNullLogger());

    const result = await service.executeCarryOver(
      sourceReportId,
      targetReportId,
    );

    const currentTexts = result.targetSection.items.map((i) => i.text);
    expect(currentTexts).not.toContain("Alpha current item — should NOT carry");
  });

  it("does NOT carry already carried-over items", async () => {
    // sourceAlpha has a next item with carriedOver=true: should be skipped
    const target = makeTargetSection(sourceAlpha);
    const repo = createInMemoryRepository({
      sourceSections: [sourceAlpha],
      targetSections: [target],
    });
    const service = new CarryOverService(repo, createNullLogger());

    const result = await service.executeCarryOver(
      sourceReportId,
      targetReportId,
    );

    const texts = result.targetSection.items.map((i) => i.text);
    expect(texts).not.toContain(
      "Alpha already-carried next — should NOT carry again",
    );
    expect(result.targetSection.items).toHaveLength(1);
  });

  it("carries unresolved decisions (resolvedAt === null)", async () => {
    const target = makeTargetSection(sourceAlpha);
    const repo = createInMemoryRepository({
      sourceSections: [sourceAlpha],
      targetSections: [target],
    });
    const service = new CarryOverService(repo, createNullLogger());

    const result = await service.executeCarryOver(
      sourceReportId,
      targetReportId,
    );

    const carriedDecisions = result.targetSection.decisions;
    expect(carriedDecisions).toHaveLength(1);
    expect(expectDefined(carriedDecisions[0]).text).toBe(
      "Unresolved decision alpha",
    );
    expect(expectDefined(carriedDecisions[0]).resolvedAt).toBeNull();
  });

  it("does NOT carry resolved decisions", async () => {
    const target = makeTargetSection(sourceAlpha);
    const repo = createInMemoryRepository({
      sourceSections: [sourceAlpha],
      targetSections: [target],
    });
    const service = new CarryOverService(repo, createNullLogger());

    const result = await service.executeCarryOver(
      sourceReportId,
      targetReportId,
    );

    const decisionTexts = result.targetSection.decisions.map((d) => d.text);
    expect(decisionTexts).not.toContain("Resolved decision alpha");
  });

  it("deduplicates: returns existing execution on second call", async () => {
    const target = makeTargetSection(sourceAlpha);
    const repo = createInMemoryRepository({
      sourceSections: [sourceAlpha],
      targetSections: [target],
    });
    const service = new CarryOverService(repo, createNullLogger());

    const first = await service.executeCarryOver(
      sourceReportId,
      targetReportId,
    );
    const second = await service.executeCarryOver(
      sourceReportId,
      targetReportId,
    );

    expect(second.execution.id).toBe(first.execution.id);
    expect(second.execution.dedupeKey).toBe(
      `${sourceReportId}:${targetReportId}`,
    );
    expect(second.records).toHaveLength(0);
    expect(first.records.length).toBeGreaterThan(0);
  });

  it("matches sections by authorId", async () => {
    const targetAlpha = makeTargetSection(sourceAlpha);
    const repo = createInMemoryRepository({
      sourceSections: [sourceAlpha],
      targetSections: [targetAlpha],
    });
    const service = new CarryOverService(repo, createNullLogger());

    const result = await service.executeCarryOver(
      sourceReportId,
      targetReportId,
    );

    // Target section matched via authorId — items and decisions appear
    expect(result.targetSection.authorId).toBe(leadAlphaId);
    expect(result.targetSection.items.length).toBeGreaterThan(0);
    expect(result.targetSection.decisions.length).toBeGreaterThan(0);
  });

  it("handles multiple sections from different leads", async () => {
    const targetAlpha = makeTargetSection(sourceAlpha);
    const targetBeta = makeTargetSection(sourceBeta);
    const targetGamma = makeTargetSection(sourceGamma);

    const repo = createInMemoryRepository({
      sourceSections: [sourceAlpha, sourceBeta, sourceGamma],
      targetSections: [targetAlpha, targetBeta, targetGamma],
    });
    const service = new CarryOverService(repo, createNullLogger());

    const result = await service.executeCarryOver(
      sourceReportId,
      targetReportId,
    );

    // sourceAlpha: 1 next item + 1 unresolved decision = 2 records
    // sourceBeta: 1 next item + 1 unresolved decision = 2 records
    // sourceGamma: 1 next item + 0 decisions = 1 record → 5 total
    expect(result.records).toHaveLength(5);
    expect(result.execution.carriedItemCount).toBe(3);
    expect(result.execution.carriedDecisionCount).toBe(2);
    expect(result.execution.status).toBe("completed");
  });

  it("empty items/decisions = 0 carried counts", async () => {
    // Source section with only current items and only resolved decisions
    const sourceEmpty: ReportSectionReadModel = makeSection({
      reportSectionId: "d1d10000-d1d1-4d1d-8d1d-d1d1d1d1d1d1",
      reportId: sourceReportId,
      authorId: leadAlphaId,
      authorName: "Lead Alpha",
      items: [
        {
          id: "e6e60000-e6e6-4e6e-8e6e-e6e6e6e6e6e6",
          projectId: projectAlphaId,
          type: "current",
          text: "Only current item here",
          tag: "support",
          workflowStatus: "done",
          carriedOver: false,
          stageNames: ["Development"],
        },
      ],
      decisions: [
        {
          id: "f4f40000-f4f4-4f4f-8f4f-f4f4f4f4f4f4",
          text: "Already resolved decision",
          owner: "Lead Alpha",
          deadline: null,
          impact: "Done",
          resolvedAt: new Date("2026-04-01T12:00:00.000Z"),
          stageNames: ["Development"],
        },
      ],
    });

    const target = makeTargetSection(sourceEmpty);
    const repo = createInMemoryRepository({
      sourceSections: [sourceEmpty],
      targetSections: [target],
    });
    const service = new CarryOverService(repo, createNullLogger());

    const result = await service.executeCarryOver(
      sourceReportId,
      targetReportId,
    );

    expect(result.execution.carriedItemCount).toBe(0);
    expect(result.execution.carriedDecisionCount).toBe(0);
    expect(result.records).toHaveLength(0);
    expect(result.targetSection.items).toHaveLength(0);
    expect(result.targetSection.decisions).toHaveLength(0);
  });

  it("carry-over creates items in target section", async () => {
    const target = makeTargetSection(sourceAlpha);
    expect(target.items).toHaveLength(0);

    const repo = createInMemoryRepository({
      sourceSections: [sourceAlpha],
      targetSections: [target],
    });
    const service = new CarryOverService(repo, createNullLogger());

    const result = await service.executeCarryOver(
      sourceReportId,
      targetReportId,
    );

    expect(result.targetSection.items.length).toBeGreaterThan(0);
  });

  it("carry-over marks items as carriedOver=true", async () => {
    const target = makeTargetSection(sourceAlpha);
    const repo = createInMemoryRepository({
      sourceSections: [sourceAlpha],
      targetSections: [target],
    });
    const service = new CarryOverService(repo, createNullLogger());

    const result = await service.executeCarryOver(
      sourceReportId,
      targetReportId,
    );

    const carriedItems = result.targetSection.items.filter(
      (i) => i.carriedOver,
    );
    expect(carriedItems.length).toBeGreaterThan(0);
    expect(result.targetSection.items.every((i) => i.carriedOver)).toBe(true);
  });

  it("carry-over with source having no eligible items produces 0 items", async () => {
    // Source with only current items (no next items to carry)
    const sourceNoNext: ReportSectionReadModel = makeSection({
      reportSectionId: "x1x10000-x1x1-4x1x-8x1x-x1x1x1x1x1x1",
      reportId: sourceReportId,
      authorId: leadAlphaId,
      authorName: "Lead Alpha",
      items: [
        {
          id: "e7e70000-e7e7-4e7e-8e7e-e7e7e7e7e7e7",
          projectId: projectAlphaId,
          type: "current",
          text: "Current only",
          tag: "feature",
          workflowStatus: "done",
          carriedOver: false,
          stageNames: ["Development"],
        },
      ],
      decisions: [],
    });
    const target = makeTargetSection(sourceNoNext);
    const repo = createInMemoryRepository({
      sourceSections: [sourceNoNext],
      targetSections: [target],
    });
    const service = new CarryOverService(repo, createNullLogger());

    const result = await service.executeCarryOver(
      sourceReportId,
      targetReportId,
    );

    expect(result.execution.carriedItemCount).toBe(0);
    expect(result.execution.carriedDecisionCount).toBe(0);
    expect(result.targetSection.items).toHaveLength(0);
  });

  it("sets carriedItemCount and carriedDecisionCount correctly", async () => {
    const targetAlpha = makeTargetSection(sourceAlpha);
    const targetBeta = makeTargetSection(sourceBeta);

    const repo = createInMemoryRepository({
      sourceSections: [sourceAlpha, sourceBeta],
      targetSections: [targetAlpha, targetBeta],
    });
    const service = new CarryOverService(repo, createNullLogger());

    const result = await service.executeCarryOver(
      sourceReportId,
      targetReportId,
    );

    // sourceAlpha: 1 eligible next item, 1 unresolved decision
    // sourceBeta:  1 eligible next item, 1 unresolved decision
    expect(result.execution.carriedItemCount).toBe(2);
    expect(result.execution.carriedDecisionCount).toBe(2);

    // Total records = 2 items + 2 decisions = 4
    expect(result.records).toHaveLength(4);

    // Verify record structure — each record has the right source/target report IDs
    for (const record of result.records) {
      expect(record.sourceReportId).toBe(sourceReportId);
      expect(record.targetReportId).toBe(targetReportId);
      expect(record.status).toBe("completed");
      expect(record.carriedAt).toBeInstanceOf(Date);
    }

    const itemRecords = result.records.filter((r) => r.sourceItemId !== null);
    expect(itemRecords).toHaveLength(2);
    for (const r of itemRecords) {
      expect(r.targetItemId).not.toBeNull();
      expect(r.sourceDecisionId).toBeNull();
      expect(r.targetDecisionId).toBeNull();
    }

    const decisionRecords = result.records.filter(
      (r) => r.sourceDecisionId !== null,
    );
    expect(decisionRecords).toHaveLength(2);
    for (const r of decisionRecords) {
      expect(r.targetDecisionId).not.toBeNull();
      expect(r.sourceItemId).toBeNull();
      expect(r.targetItemId).toBeNull();
    }
  });

  it("source lead with no matching target section does not inflate counts or emit dangling records", async () => {
    // sourceGamma's author has NO section in the target report, so its row
    // cannot be persisted and must not be counted or recorded.
    const targetAlpha = makeTargetSection(sourceAlpha);
    const repo = createInMemoryRepository({
      sourceSections: [sourceAlpha, sourceGamma],
      targetSections: [targetAlpha],
    });
    const service = new CarryOverService(repo, createNullLogger());

    const result = await service.executeCarryOver(
      sourceReportId,
      targetReportId,
    );

    // Only sourceAlpha matches: 1 item + 1 decision.
    expect(result.execution.carriedItemCount).toBe(1);
    expect(result.execution.carriedDecisionCount).toBe(1);
    expect(result.records).toHaveLength(2);
    // No record references sourceGamma's unmatched item.
    const gammaItemId = "e5e50000-e5e5-4e5e-8e5e-e5e5e5e5e5e5";
    expect(result.records.some((r) => r.sourceItemId === gammaItemId)).toBe(
      false,
    );
  });

  it("rejects carry-over into a published target report (no write)", async () => {
    const repo = createInMemoryRepository({
      sourceSections: [sourceAlpha],
      targetSections: [makeTargetSection(sourceAlpha)],
      targetReportState: {
        status: "published",
        periodState: "published",
        periodStatus: "published",
        archived: false,
        autoPublished: false,
        autoArchived: false,
        publishedAt: new Date(),
        publishedById: null,
        reopenedAt: null,
      },
    });
    const saveSpy = vi.spyOn(repo, "saveCarryOver");
    const service = new CarryOverService(repo, createNullLogger());

    await expect(
      service.executeCarryOver(sourceReportId, targetReportId),
    ).rejects.toThrow(CarryOverDomainError);
    expect(saveSpy).not.toHaveBeenCalled();
  });

  it("rejects carry-over into an archived target report (no write)", async () => {
    const repo = createInMemoryRepository({
      sourceSections: [sourceAlpha],
      targetSections: [makeTargetSection(sourceAlpha)],
      targetReportState: {
        status: "draft",
        periodState: "archived",
        periodStatus: "open",
        archived: true,
        autoPublished: false,
        autoArchived: false,
        publishedAt: null,
        publishedById: null,
        reopenedAt: null,
      },
    });
    const saveSpy = vi.spyOn(repo, "saveCarryOver");
    const service = new CarryOverService(repo, createNullLogger());

    await expect(
      service.executeCarryOver(sourceReportId, targetReportId),
    ).rejects.toThrow(CarryOverDomainError);
    expect(saveSpy).not.toHaveBeenCalled();
  });
});
