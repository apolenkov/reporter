import type { ReportSectionReadModel } from "@weeklyreport/shared";
import { describe, expect, it, vi } from "vitest";

import { createNullLogger } from "../../../../lib/logger/logger.js";
import { expectDefined } from "../../../../test-utils/expect-defined.js";
import { NOOP_REPORT_SECTIONS_TELEMETRY } from "../lead-form/report-sections-telemetry.port.js";
import { ReportSectionAccessError, ReportSectionsService } from "./report-sections.service";
import {
  baseSection,
  createRepository,
  validDraftFor,
  validSubmitFor,
} from "./report-sections.service.fixtures.js";

describe("ReportSectionsService", () => {
  it("loads a lead section as one typed payload", async () => {
    const service = new ReportSectionsService(
      createRepository(baseSection),
      NOOP_REPORT_SECTIONS_TELEMETRY,
      createNullLogger(),
    );

    await expect(
      service.getActiveSection(baseSection.reportSectionId, baseSection.authorId),
    ).resolves.toMatchObject({
      reportSectionId: baseSection.reportSectionId,
      version: 1,
      projects: [{ projectName: "Project 1" }],
      items: [{ text: "Current item" }],
    });
  });

  it("saves draft without changing submitted state", async () => {
    const service = new ReportSectionsService(
      createRepository(baseSection),
      NOOP_REPORT_SECTIONS_TELEMETRY,
      createNullLogger(),
    );
    const saved = await service.saveDraft(
      {
        reportSectionId: baseSection.reportSectionId,
        version: 1,
        status: "draft",
        stageStatuses: [
          {
            projectId: expectDefined(baseSection.projects[0]).projectId,
            stageId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
            status: "yellow",
          },
        ],
        activityStatuses: [],
        projectStatuses: [
          {
            projectId: expectDefined(baseSection.projects[0]).projectId,
            status: "yellow",
          },
        ],
        items: baseSection.items,
        risks: [],
        decisions: [],
      },
      baseSection.authorId,
    );

    expect(saved.status).toBe("draft");
    expect(saved.submittedAt).toBeNull();
    expect(saved.projects[0]?.ownedStages[0]?.status).toBe("yellow");
  });

  it("rejects saveDraft for another user section when actor is supplied", async () => {
    const service = new ReportSectionsService(
      createRepository(baseSection),
      NOOP_REPORT_SECTIONS_TELEMETRY,
      createNullLogger(),
    );

    await expect(
      service.saveDraft(
        {
          reportSectionId: baseSection.reportSectionId,
          version: 1,
          status: "draft",
          stageStatuses: [],
          activityStatuses: [],
          projectStatuses: [
            {
              projectId: expectDefined(baseSection.projects[0]).projectId,
              status: "yellow",
            },
          ],
          items: baseSection.items,
          risks: [],
          decisions: [],
        },
        "55555555-5555-4555-8555-555555555555",
      ),
    ).rejects.toBeInstanceOf(ReportSectionAccessError);
  });

  // Fail-closed: the writing actor is mandatory and must own the section — an
  // unauthorized actor never reaches the repository write.
  it.each([
    {
      method: "saveDraft",
      call: (s: ReportSectionsService) =>
        s.saveDraft(validDraftFor(baseSection), "55555555-5555-4555-8555-555555555555"),
    },
    {
      method: "submitSection",
      call: (s: ReportSectionsService) =>
        s.submitSection(validSubmitFor(baseSection), "55555555-5555-4555-8555-555555555555"),
    },
  ] as const)("$method rejects an unauthorized actor before any write", async ({ call }) => {
    const repo = createRepository(baseSection);
    const saveSection = vi.fn();
    repo.saveSection = saveSection;
    const service = new ReportSectionsService(
      repo,
      NOOP_REPORT_SECTIONS_TELEMETRY,
      createNullLogger(),
    );

    await expect(call(service)).rejects.toBeInstanceOf(ReportSectionAccessError);
    expect(saveSection).not.toHaveBeenCalled();
  });

  it("rejects submit when traffic light is missing", async () => {
    const service = new ReportSectionsService(
      createRepository(baseSection),
      NOOP_REPORT_SECTIONS_TELEMETRY,
      createNullLogger(),
    );

    await expect(
      service.submitSection(
        {
          reportSectionId: baseSection.reportSectionId,
          version: 1,
          status: "draft",
          stageStatuses: [],
          activityStatuses: [],
          confirmed: true,
          projectStatuses: [
            {
              projectId: "99999999-9999-4999-8999-999999999999",
              status: "green",
            },
          ],
          items: baseSection.items,
          risks: [],
          decisions: [],
        },
        baseSection.authorId,
      ),
    ).rejects.toMatchObject({
      code: "MISSING_TRAFFIC_LIGHT",
    });
  });

  it("rejects submit for another user section before validation", async () => {
    const service = new ReportSectionsService(
      createRepository(baseSection),
      NOOP_REPORT_SECTIONS_TELEMETRY,
      createNullLogger(),
    );

    await expect(
      service.submitSection(
        {
          reportSectionId: baseSection.reportSectionId,
          version: 1,
          status: "draft",
          stageStatuses: [],
          activityStatuses: [],
          confirmed: true,
          projectStatuses: [
            {
              projectId: expectDefined(baseSection.projects[0]).projectId,
              status: "green",
            },
          ],
          items: baseSection.items,
          risks: [],
          decisions: [],
        },
        "55555555-5555-4555-8555-555555555555",
      ),
    ).rejects.toBeInstanceOf(ReportSectionAccessError);
  });

  it("submits by read-model scope and does not require owner-only projects", async () => {
    const service = new ReportSectionsService(
      createRepository(baseSection),
      NOOP_REPORT_SECTIONS_TELEMETRY,
      createNullLogger(),
    );

    const saved = await service.submitSection(
      {
        reportSectionId: baseSection.reportSectionId,
        version: 1,
        status: "draft",
        stageStatuses: [
          {
            projectId: "44444444-4444-4444-8444-444444444444",
            stageId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
            status: "green",
          },
        ],
        activityStatuses: [],
        confirmed: true,
        projectStatuses: [
          {
            projectId: expectDefined(baseSection.projects[0]).projectId,
            status: "green",
          },
        ],
        items: baseSection.items,
        risks: [],
        decisions: [],
      },
      baseSection.authorId,
    );

    expect(saved.status).toBe("submitted");
    expect(saved.projects).toHaveLength(1);
    expect(saved.projects[0]?.projectId).toBe(expectDefined(baseSection.projects[0]).projectId);
  });

  describe("saveDraft — published report guard", () => {
    it("rejects editing a section when the period is published", async () => {
      const repo = createRepository(baseSection);
      repo.getReportPeriodWriteGateForSection = () =>
        Promise.resolve({ periodStatus: "published", archived: false });

      const service = new ReportSectionsService(
        repo,
        NOOP_REPORT_SECTIONS_TELEMETRY,
        createNullLogger(),
      );

      await expect(
        service.saveDraft(
          {
            reportSectionId: baseSection.reportSectionId,
            version: 1,
            status: "draft",
            stageStatuses: [],
            activityStatuses: [],
            projectStatuses: [
              {
                projectId: expectDefined(baseSection.projects[0]).projectId,
                status: "yellow",
              },
            ],
            items: baseSection.items,
            risks: [],
            decisions: [],
          },
          baseSection.authorId,
        ),
      ).rejects.toMatchObject({
        code: "SECTION_ALREADY_SUBMITTED",
        message: "Cannot edit sections of a published report.",
      });
    });

    it("rejects editing an archived section while its period status is open", async () => {
      const repo = createRepository(baseSection);
      repo.getReportPeriodWriteGateForSection = () =>
        Promise.resolve({ periodStatus: "open", archived: true });
      const saveSection = vi.spyOn(repo, "saveSection");
      const service = new ReportSectionsService(
        repo,
        NOOP_REPORT_SECTIONS_TELEMETRY,
        createNullLogger(),
      );

      await expect(
        service.saveDraft(validDraftFor(baseSection), baseSection.authorId),
      ).rejects.toMatchObject({
        code: "SECTION_ALREADY_SUBMITTED",
        message: "Cannot edit sections of a published report.",
      });
      expect(saveSection).not.toHaveBeenCalled();
    });

    it("allows editing when the period is open", async () => {
      const repo = createRepository(baseSection);
      // The default write gate is non-archived and open.
      const service = new ReportSectionsService(
        repo,
        NOOP_REPORT_SECTIONS_TELEMETRY,
        createNullLogger(),
      );

      const saved = await service.saveDraft(
        {
          reportSectionId: baseSection.reportSectionId,
          version: 1,
          status: "draft",
          stageStatuses: [
            {
              projectId: expectDefined(baseSection.projects[0]).projectId,
              stageId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
              status: "green",
            },
          ],
          activityStatuses: [],
          projectStatuses: [
            {
              projectId: expectDefined(baseSection.projects[0]).projectId,
              status: "green",
            },
          ],
          items: baseSection.items,
          risks: [],
          decisions: [],
        },
        baseSection.authorId,
      );

      expect(saved.status).toBe("draft");
      expect(saved.projects[0]?.trafficLight).toBe("green");
    });

    it("allows editing when the write gate reports a reopened period", async () => {
      const repo = createRepository(baseSection);
      // The service consumes periodStatus and archived from the write gate;
      // this fixture supplies the editable reopened combination.
      repo.getReportPeriodWriteGateForSection = () =>
        Promise.resolve({ periodStatus: "reopened", archived: false });

      const service = new ReportSectionsService(
        repo,
        NOOP_REPORT_SECTIONS_TELEMETRY,
        createNullLogger(),
      );

      const saved = await service.saveDraft(
        {
          reportSectionId: baseSection.reportSectionId,
          version: 1,
          status: "draft",
          stageStatuses: [
            {
              projectId: expectDefined(baseSection.projects[0]).projectId,
              stageId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
              status: "green",
            },
          ],
          activityStatuses: [],
          projectStatuses: [
            {
              projectId: expectDefined(baseSection.projects[0]).projectId,
              status: "green",
            },
          ],
          items: baseSection.items,
          risks: [],
          decisions: [],
        },
        baseSection.authorId,
      );

      expect(saved.status).toBe("draft");
      expect(saved.projects[0]?.trafficLight).toBe("green");
    });

    it("reads editability via getReportPeriodWriteGateForSection keyed on the section id", async () => {
      const repo = createRepository(baseSection);
      const calls: string[] = [];
      const original = repo.getReportPeriodWriteGateForSection.bind(repo);
      repo.getReportPeriodWriteGateForSection = async (sectionId: string) => {
        calls.push(sectionId);
        return original(sectionId);
      };

      const service = new ReportSectionsService(
        repo,
        NOOP_REPORT_SECTIONS_TELEMETRY,
        createNullLogger(),
      );

      await service.saveDraft(
        {
          reportSectionId: baseSection.reportSectionId,
          version: 1,
          status: "draft",
          stageStatuses: [],
          activityStatuses: [],
          projectStatuses: [
            {
              projectId: expectDefined(baseSection.projects[0]).projectId,
              status: "yellow",
            },
          ],
          items: baseSection.items,
          risks: [],
          decisions: [],
        },
        baseSection.authorId,
      );

      expect(calls).toEqual([baseSection.reportSectionId]);
    });

    it("rejects saveDraft on an already-submitted section", async () => {
      const service = new ReportSectionsService(
        createRepository({
          ...baseSection,
          status: "submitted",
          submittedAt: new Date("2026-04-06T12:00:00.000Z"),
          projects: [
            {
              ...expectDefined(baseSection.projects[0]),
              trafficLight: "green",
            },
          ],
        }),
        NOOP_REPORT_SECTIONS_TELEMETRY,
        createNullLogger(),
      );

      await expect(
        service.saveDraft(
          {
            reportSectionId: baseSection.reportSectionId,
            version: 1,
            status: "draft",
            stageStatuses: [],
            activityStatuses: [],
            projectStatuses: [
              {
                projectId: expectDefined(baseSection.projects[0]).projectId,
                status: "yellow",
              },
            ],
            items: baseSection.items,
            risks: [],
            decisions: [],
          },
          baseSection.authorId,
        ),
      ).rejects.toMatchObject({
        code: "SECTION_ALREADY_SUBMITTED",
        message: "Submitted sections are read-only.",
      });
    });
  });

  describe("submitSection — published period guard", () => {
    const greenSection: ReportSectionReadModel = {
      ...baseSection,
      status: "draft",
      submittedAt: null,
      projects: [{ ...expectDefined(baseSection.projects[0]), trafficLight: "green" }],
    };

    const submitPayload = {
      reportSectionId: baseSection.reportSectionId,
      version: 1,
      status: "draft" as const,
      stageStatuses: [
        {
          projectId: "44444444-4444-4444-8444-444444444444",
          stageId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          status: "green" as const,
        },
      ],
      activityStatuses: [],
      confirmed: true as const,
      projectStatuses: [
        {
          projectId: expectDefined(baseSection.projects[0]).projectId,
          status: "green" as const,
        },
      ],
      items: baseSection.items,
      risks: [],
      decisions: [],
    };

    it("rejects submitting a draft section on a published period", async () => {
      const repo = createRepository(greenSection);
      repo.getReportPeriodWriteGateForSection = () =>
        Promise.resolve({ periodStatus: "published", archived: false });

      const service = new ReportSectionsService(
        repo,
        NOOP_REPORT_SECTIONS_TELEMETRY,
        createNullLogger(),
      );

      await expect(
        service.submitSection(submitPayload, baseSection.authorId),
      ).rejects.toMatchObject({
        code: "SECTION_ALREADY_SUBMITTED",
        message: "Cannot submit sections of a published report.",
      });
    });

    it("rejects an archived reopened period before deadline lookup or mutation", async () => {
      const repo = createRepository(greenSection);
      repo.getReportPeriodWriteGateForSection = () =>
        Promise.resolve({ periodStatus: "reopened", archived: true });
      const getReportMeta = vi.spyOn(repo, "getReportMeta");
      const saveSection = vi.spyOn(repo, "saveSection");
      const service = new ReportSectionsService(
        repo,
        NOOP_REPORT_SECTIONS_TELEMETRY,
        createNullLogger(),
      );

      await expect(
        service.submitSection(submitPayload, baseSection.authorId),
      ).rejects.toMatchObject({
        code: "SECTION_ALREADY_SUBMITTED",
        message: "Cannot submit sections of a published report.",
      });
      expect(getReportMeta).not.toHaveBeenCalled();
      expect(saveSection).not.toHaveBeenCalled();
    });

    it("succeeds submitting a draft section on an open period", async () => {
      const service = new ReportSectionsService(
        createRepository(greenSection),
        NOOP_REPORT_SECTIONS_TELEMETRY,
        createNullLogger(),
      );

      const saved = await service.submitSection(submitPayload, baseSection.authorId);

      expect(saved.status).toBe("submitted");
    });

    it("succeeds submitting a draft section on a reopened period", async () => {
      const repo = createRepository(greenSection);
      repo.getReportPeriodWriteGateForSection = () =>
        Promise.resolve({ periodStatus: "reopened", archived: false });

      const service = new ReportSectionsService(
        repo,
        NOOP_REPORT_SECTIONS_TELEMETRY,
        createNullLogger(),
      );

      const saved = await service.submitSection(submitPayload, baseSection.authorId);

      expect(saved.status).toBe("submitted");
    });
  });
});
