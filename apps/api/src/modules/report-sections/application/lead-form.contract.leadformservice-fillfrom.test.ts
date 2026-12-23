import { describe, expect, it, vi } from "vitest";

import { LeadFormConstraintError, LeadFormService } from "./lead-form/lead-form.service";
import { NOOP_REPORT_SECTIONS_TELEMETRY } from "./lead-form/report-sections-telemetry.port.js";
import {
  AUTHOR_ID,
  createMockRepository,
  draftSection,
  OTHER_USER_ID,
  SECTION_ID,
  SOURCE_SECTION_ID,
  submittedSection,
} from "./tests/lead-form-contract-harness.js";

// ---------------------------------------------------------------------------
// fillFrom
// ---------------------------------------------------------------------------

describe("LeadFormService — fillFrom", () => {
  it("copies items from the source section into the target", async () => {
    const repo = createMockRepository({
      getSectionById: vi.fn().mockResolvedValue(structuredClone(draftSection)),
      fillFromSection: vi.fn().mockResolvedValue(7),
    });
    const service = new LeadFormService(repo, NOOP_REPORT_SECTIONS_TELEMETRY);

    const result = await service.fillFrom(SECTION_ID, SOURCE_SECTION_ID, {
      userId: AUTHOR_ID,
      expectedVersion: 1,
    });

    expect(result).toMatchObject({ success: true, copiedItems: 7 });
    expect(result.section).toBeDefined();
    expect(repo.fillFromSection).toHaveBeenCalledWith(SECTION_ID, SOURCE_SECTION_ID, {
      expectedVersion: 1,
      deletions: [],
    });
  });

  it("hands the author's deletion intents to the fill", async () => {
    const repo = createMockRepository({
      getSectionById: vi.fn().mockResolvedValue(structuredClone(draftSection)),
      fillFromSection: vi.fn().mockResolvedValue(0),
    });
    const service = new LeadFormService(repo, NOOP_REPORT_SECTIONS_TELEMETRY);
    const deletions = [{ kind: "risk" as const, stableId: SOURCE_SECTION_ID }];

    await service.fillFrom(SECTION_ID, SOURCE_SECTION_ID, {
      userId: AUTHOR_ID,
      expectedVersion: 1,
      deletions,
    });

    expect(repo.fillFromSection).toHaveBeenCalledWith(SECTION_ID, SOURCE_SECTION_ID, {
      expectedVersion: 1,
      deletions,
    });
  });

  it("fails for another user's section", async () => {
    const repo = createMockRepository({
      getSectionById: vi.fn().mockResolvedValue(structuredClone(draftSection)),
    });
    const service = new LeadFormService(repo, NOOP_REPORT_SECTIONS_TELEMETRY);

    await expect(
      service.fillFrom(SECTION_ID, SOURCE_SECTION_ID, {
        userId: OTHER_USER_ID,
        expectedVersion: 1,
      }),
    ).rejects.toThrow("Can only fill your own section.");
  });

  // A closed published period must reject fillFrom so its live records cannot
  // diverge from the published snapshot. Reopened periods remain editable.
  it("fails for a section in a published report", async () => {
    const repo = createMockRepository({
      getSectionById: vi.fn().mockResolvedValue(structuredClone(draftSection)),
      getReportPeriodStatusForSection: vi.fn().mockResolvedValue("published"),
    });
    const service = new LeadFormService(repo, NOOP_REPORT_SECTIONS_TELEMETRY);

    await expect(
      service.fillFrom(SECTION_ID, SOURCE_SECTION_ID, {
        userId: AUTHOR_ID,
        expectedVersion: 1,
      }),
    ).rejects.toThrow("Cannot fill a section of a published report.");
    // The mutating repo call must never be reached.
    expect(repo.fillFromSection).not.toHaveBeenCalled();
  });

  it("allows a section in a reopened report (editable again, excluded from viewer search)", async () => {
    const repo = createMockRepository({
      getSectionById: vi.fn().mockResolvedValue(structuredClone(draftSection)),
      getReportPeriodStatusForSection: vi.fn().mockResolvedValue("reopened"),
      fillFromSection: vi.fn().mockResolvedValue(3),
    });
    const service = new LeadFormService(repo, NOOP_REPORT_SECTIONS_TELEMETRY);

    const result = await service.fillFrom(SECTION_ID, SOURCE_SECTION_ID, {
      userId: AUTHOR_ID,
      expectedVersion: 1,
    });

    expect(result).toMatchObject({ success: true, copiedItems: 3 });
    expect(result.section).toBeDefined();
  });

  it("fails for a submitted section", async () => {
    const repo = createMockRepository({
      getSectionById: vi.fn().mockResolvedValue(structuredClone(submittedSection)),
    });
    const service = new LeadFormService(repo, NOOP_REPORT_SECTIONS_TELEMETRY);

    await expect(
      service.fillFrom(SECTION_ID, SOURCE_SECTION_ID, {
        userId: AUTHOR_ID,
        expectedVersion: 1,
      }),
    ).rejects.toThrow("Cannot fill a submitted section.");
  });

  it("fails when target section does not exist", async () => {
    const repo = createMockRepository();
    const service = new LeadFormService(repo, NOOP_REPORT_SECTIONS_TELEMETRY);

    await expect(
      service.fillFrom(SECTION_ID, SOURCE_SECTION_ID, {
        userId: AUTHOR_ID,
        expectedVersion: 1,
      }),
    ).rejects.toThrow(`Target section ${SECTION_ID} not found.`);
  });

  it("fails when source section does not exist before copying", async () => {
    const repo = createMockRepository({
      getSectionById: vi.fn((id: string) =>
        Promise.resolve(id === SECTION_ID ? structuredClone(draftSection) : null),
      ),
    });
    const service = new LeadFormService(repo, NOOP_REPORT_SECTIONS_TELEMETRY);

    await expect(
      service.fillFrom(SECTION_ID, SOURCE_SECTION_ID, {
        userId: AUTHOR_ID,
        expectedVersion: 1,
      }),
    ).rejects.toThrow(`Source section ${SOURCE_SECTION_ID} not found.`);
    expect(repo.fillFromSection).not.toHaveBeenCalled();
  });

  // Self-fill is not a copy: the transaction delete-recreates the target's own
  // rows under new identities and drops non-carryable ones. The argument-level
  // guard must reject before any repository read, so fillFromSection — the
  // only mutation — can never run.
  it("rejects source === target before any repository read or copy", async () => {
    const repo = createMockRepository({
      getSectionById: vi.fn().mockResolvedValue(structuredClone(draftSection)),
    });
    const service = new LeadFormService(repo, NOOP_REPORT_SECTIONS_TELEMETRY);

    await expect(
      service.fillFrom(SECTION_ID, SECTION_ID, {
        userId: AUTHOR_ID,
        expectedVersion: 1,
      }),
    ).rejects.toBeInstanceOf(LeadFormConstraintError);
    await expect(
      service.fillFrom(SECTION_ID, SECTION_ID, {
        userId: AUTHOR_ID,
        expectedVersion: 1,
      }),
    ).rejects.toThrow("Cannot fill a section from itself.");
    expect(repo.getSectionById).not.toHaveBeenCalled();
    expect(repo.fillFromSection).not.toHaveBeenCalled();
  });
});
