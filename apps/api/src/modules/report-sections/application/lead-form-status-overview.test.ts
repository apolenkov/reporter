import { leadStatusOverviewOutputSchema } from "@weeklyreport/shared";
import { describe, expect, it, vi } from "vitest";

import { LeadFormAccessError, LeadFormService } from "./lead-form/lead-form.service.js";
import { NOOP_REPORT_SECTIONS_TELEMETRY } from "./lead-form/report-sections-telemetry.port.js";
import {
  AUTHOR_ID,
  createMockRepository,
  draftSection,
  forPeriod,
  OTHER_USER_ID,
  PROJECT_ID,
  REPORT_ID,
} from "./tests/lead-form-contract-harness.js";

const PERIOD = {
  reportId: REPORT_ID,
  periodStart: new Date("2026-08-24T00:00:00.000Z"),
  periodEnd: new Date("2026-08-30T23:59:59.999Z"),
};

function firstDraftItem() {
  const item = draftSection.items.at(0);
  if (item === undefined) {
    throw new Error("Expected the contract fixture to contain an item.");
  }
  return item;
}

describe("LeadFormService — getStatusOverview", () => {
  it("returns the authorized selected section with no-predecessor state", async () => {
    const ownerSection = {
      ...structuredClone(draftSection),
      items: [
        {
          ...firstDraftItem(),
          workflowStatus: "paused" as const,
          pausedReason: "Waiting for author-only approval",
        },
      ],
    };
    const getStatusOverviewPeriods = vi.fn().mockResolvedValue({
      current: PERIOD,
      predecessor: {
        availability: "unavailable",
        reason: "no_predecessor",
      },
    });
    const repo = createMockRepository({
      getSectionForPeriod: vi.fn().mockResolvedValue(forPeriod(ownerSection, false)),
      getStatusOverviewPeriods,
    });

    const result = await new LeadFormService(
      repo,
      NOOP_REPORT_SECTIONS_TELEMETRY,
    ).getStatusOverview(REPORT_ID, AUTHOR_ID, { role: "lead" });

    expect(result.current.section).toEqual(ownerSection);
    expect(result.current.section.items[0]).toHaveProperty(
      "pausedReason",
      "Waiting for author-only approval",
    );
    expect(result.predecessor).toEqual({
      availability: "unavailable",
      reason: "no_predecessor",
    });
    expect(getStatusOverviewPeriods).toHaveBeenCalledWith(REPORT_ID, {
      authorId: AUTHOR_ID,
      viewerId: AUTHOR_ID,
      role: "lead",
    });
    // The overview shows finished records only, to the author as well.
    expect(repo.getOwnDraftSection).not.toHaveBeenCalled();
  });

  it("does not read a predecessor when selected cross-author access is denied", async () => {
    const getStatusOverviewPeriods = vi.fn();
    const repo = createMockRepository({
      getSectionForPeriod: vi
        .fn()
        .mockResolvedValue(forPeriod(structuredClone(draftSection), false)),
      getSharedNonArchivedProductIds: vi.fn().mockResolvedValue([]),
      getStatusOverviewPeriods,
    });

    await expect(
      new LeadFormService(repo, NOOP_REPORT_SECTIONS_TELEMETRY).getStatusOverview(
        REPORT_ID,
        AUTHOR_ID,
        { role: "lead", requestedAuthorId: OTHER_USER_ID },
      ),
    ).rejects.toBeInstanceOf(LeadFormAccessError);
    expect(getStatusOverviewPeriods).not.toHaveBeenCalled();
  });

  it("passes the resolved foreign author only after selected access succeeds", async () => {
    const foreign = {
      ...structuredClone(draftSection),
      authorId: OTHER_USER_ID,
      authorName: "Lead Two",
      items: [
        {
          ...firstDraftItem(),
          workflowStatus: "paused" as const,
          pausedReason: "Confidential dependency",
        },
      ],
    };
    const getStatusOverviewPeriods = vi.fn().mockResolvedValue({
      current: PERIOD,
      predecessor: {
        availability: "unavailable",
        reason: "section_unavailable",
        reportId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        periodStart: new Date("2026-08-17T00:00:00.000Z"),
        periodEnd: new Date("2026-08-23T23:59:59.999Z"),
      },
    });
    const repo = createMockRepository({
      getSectionForPeriod: vi
        .fn()
        // Mock mirrors the real call signature; the unused parameter keeps the rest in position.
        .mockImplementation((_reportId: string, authorId: string) =>
          Promise.resolve(
            forPeriod(authorId === OTHER_USER_ID ? foreign : structuredClone(draftSection), false),
          ),
        ),
      getSharedNonArchivedProductIds: vi.fn().mockResolvedValue([PROJECT_ID]),
      getStatusOverviewPeriods,
    });

    const result = await new LeadFormService(
      repo,
      NOOP_REPORT_SECTIONS_TELEMETRY,
    ).getStatusOverview(REPORT_ID, AUTHOR_ID, { role: "lead", requestedAuthorId: OTHER_USER_ID });

    expect(leadStatusOverviewOutputSchema.safeParse(result).success).toBe(true);
    expect(result.current.section.items[0]).toMatchObject({
      workflowStatus: "paused",
    });
    expect(result.current.section.items[0]).not.toHaveProperty("pausedReason");
    expect(getStatusOverviewPeriods).toHaveBeenCalledWith(REPORT_ID, {
      authorId: OTHER_USER_ID,
      viewerId: AUTHOR_ID,
      role: "lead",
    });
  });
});
