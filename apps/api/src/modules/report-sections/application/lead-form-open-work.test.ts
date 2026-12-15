import { describe, expect, it, vi } from "vitest";

import { LeadFormDomainError, LeadFormService } from "./lead-form/lead-form.service.js";
import { NOOP_REPORT_SECTIONS_TELEMETRY } from "./lead-form/report-sections-telemetry.port.js";
import {
  AUTHOR_ID,
  createMockRepository,
  draftSection,
  forPeriod,
  REPORT_ID,
} from "./tests/lead-form-contract-harness.js";

describe("LeadFormService — getOpenWork", () => {
  it("authorizes the target through own by-period access before reading history", async () => {
    const getSectionForPeriod = vi
      .fn()
      .mockResolvedValue(forPeriod(structuredClone(draftSection), false));
    const getOpenWorkHistoryPage = vi.fn().mockResolvedValue({
      occurrences: [],
      nextCursor: "next-page",
    });
    const repository = createMockRepository({
      getSectionForPeriod,
      getOpenWorkHistoryPage,
    });

    const result = await new LeadFormService(
      repository,
      NOOP_REPORT_SECTIONS_TELEMETRY,
    ).getOpenWork({ reportId: REPORT_ID }, AUTHOR_ID);

    expect(result).toEqual({ occurrences: [], nextCursor: "next-page" });
    expect(getSectionForPeriod).toHaveBeenCalledWith(REPORT_ID, AUTHOR_ID);
    // Authorization needs no unfinished drafts.
    expect(repository.getOwnDraftSection).not.toHaveBeenCalled();
    expect(getOpenWorkHistoryPage).toHaveBeenCalledWith(REPORT_ID, AUTHOR_ID, {
      cursor: undefined,
      limit: 10,
    });
  });

  it("does not query history when the session author has no target section", async () => {
    const getOpenWorkHistoryPage = vi.fn();
    const repository = createMockRepository({ getOpenWorkHistoryPage });

    await expect(
      new LeadFormService(repository, NOOP_REPORT_SECTIONS_TELEMETRY).getOpenWork(
        { reportId: REPORT_ID },
        AUTHOR_ID,
      ),
    ).rejects.toBeInstanceOf(LeadFormDomainError);
    expect(getOpenWorkHistoryPage).not.toHaveBeenCalled();
  });

  it("fails if the target disappears inside the history read", async () => {
    const repository = createMockRepository({
      getSectionForPeriod: vi
        .fn()
        .mockResolvedValue(forPeriod(structuredClone(draftSection), false)),
      getOpenWorkHistoryPage: vi.fn().mockResolvedValue(null),
    });

    await expect(
      new LeadFormService(repository, NOOP_REPORT_SECTIONS_TELEMETRY).getOpenWork(
        { reportId: REPORT_ID, limit: 5 },
        AUTHOR_ID,
      ),
    ).rejects.toThrow(`Report ${REPORT_ID} not found.`);
  });
});
