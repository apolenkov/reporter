import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { PrismaService } from "../../../../infrastructure/prisma/prisma.service";
import { createNullLogger } from "../../../../lib/logger/logger.js";
import { expectDefined } from "../../../../test-utils/expect-defined.js";
import {
  cleanDatabase,
  createTestPrisma,
  disconnectTestPrisma,
  seedTestData,
  TEST_IDS,
} from "../../../../test-utils/prisma-test-helper/prisma-test-helper";
import { NOOP_REPORT_SECTIONS_TELEMETRY } from "../../application/lead-form/report-sections-telemetry.port.js";
import { ReportSectionsService } from "../../application/report-sections/report-sections.service";
import { ReportSectionsPrismaRepository } from "../report-sections/report-sections.prisma-repository";

describe("ReportSectionsPrismaRepository (integration)", () => {
  const prisma = createTestPrisma();
  let repo: ReportSectionsPrismaRepository;
  let testData: Awaited<ReturnType<typeof seedTestData>>;
  const stageId = "a0000000-0000-4000-a000-000000000aa1";

  async function assignLeadToProject() {
    await prisma.stage.create({
      data: { id: stageId, name: "Development", sortOrder: 3 },
    });
    await prisma.stageAssignment.create({
      data: {
        userId: testData.lead.id,
        stageId,
        projectId: testData.project.id,
      },
    });
  }

  beforeAll(() => {
    // The integration client crosses the repository's PrismaService injection
    // boundary through this test-only cast.
    repo = new ReportSectionsPrismaRepository(prisma as unknown as PrismaService);
  });

  beforeEach(async () => {
    await cleanDatabase();
    testData = await seedTestData(prisma);
  });

  afterAll(async () => {
    await cleanDatabase();
    await disconnectTestPrisma();
  });

  it("getSectionById returns full section with nested relations", async () => {
    await assignLeadToProject();
    await prisma.projectStatus.create({
      data: {
        reportSectionId: testData.section.id,
        projectId: testData.project.id,
        status: "green",
      },
    });

    await prisma.item.create({
      data: {
        reportSectionId: testData.section.id,
        projectId: testData.project.id,
        type: "current",
        text: "Integration test item",
        tag: "feature",
        workflowStatus: "in_progress",
        carriedOver: false,
        stageNames: ["Development"],
      },
    });

    await prisma.risk.create({
      data: {
        reportSectionId: testData.section.id,
        projectId: testData.project.id,
        risk: "Test risk",
        impact: "High",
        mitigation: "Mitigate it",
        severity: "at-risk",
        stageNames: ["Development"],
      },
    });

    await prisma.decision.create({
      data: {
        reportSectionId: testData.section.id,
        // The unified schema stores every record's single parent in projectId.
        projectId: testData.project.id,
        text: "Test decision",
        owner: "Test Lead 1",
        impact: "Medium",
        stageNames: ["Development"],
      },
    });

    const result = await repo.getSectionById(testData.section.id);

    expect(result).not.toBeNull();
    expect(expectDefined(result).reportSectionId).toBe(testData.section.id);
    expect(expectDefined(result).authorName).toBe("Test Lead 1");
    expect(expectDefined(result).status).toBe("draft");
    expect(expectDefined(result).projects).toHaveLength(1);
    // Seed risk names Development and floors product trafficLight to yellow.
    expect(expectDefined(expectDefined(result).projects[0]).trafficLight).toBe("yellow");
    expect(expectDefined(result).items).toHaveLength(1);
    expect(expectDefined(expectDefined(result).items[0]).text).toBe("Integration test item");
    expect(expectDefined(result).risks).toHaveLength(1);
    expect(expectDefined(result).decisions).toHaveLength(1);
  });

  it("getSectionById returns null for non-existent ID", async () => {
    const result = await repo.getSectionById("ffffffff-ffff-ffff-ffff-ffffffffffff");
    expect(result).toBeNull();
  });

  it("getSectionById projects a mark on a project without StageAssignment as unstaged", async () => {
    await prisma.projectStatus.create({
      data: {
        reportSectionId: testData.section.id,
        projectId: testData.project.id,
        status: "red",
      },
    });

    const result = await repo.getSectionById(testData.section.id);

    expect(result).not.toBeNull();
    const section = expectDefined(result);
    // A mark the author never stages never becomes a staged product: the entry
    // carries no owned stages, and a red signal no risk explains yields no
    // status while the stored red mark stays disclosed as the reported status.
    expect(section.projects).toHaveLength(1);
    const contribution = expectDefined(section.projects[0]);
    expect(contribution.projectId).toBe(testData.project.id);
    expect(contribution.ownedStages).toEqual([]);
    expect(contribution.stageSet).toEqual([]);
    expect(contribution.trafficLight).toBeNull();
    expect(contribution.reportedStatus).toBe("red");
  });

  it("submitSection refuses to ignore a mark on a project without StageAssignment", async () => {
    await assignLeadToProject();
    const ownerOnlyProject = await prisma.project.create({
      data: {
        id: "a0000000-0000-4000-a000-000000000101",
        name: "Owner metadata only",
        // The former leadId + GroupProduct rows collapsed onto the Project:
        // the group is an explicit column and the lead link is a ProjectLead.
        groupId: TEST_IDS.group,
        leads: { create: { leadId: testData.lead.id } },
      },
    });

    await prisma.projectStatus.createMany({
      data: [
        {
          reportSectionId: testData.section.id,
          projectId: testData.project.id,
          status: "green",
        },
        {
          reportSectionId: testData.section.id,
          projectId: ownerOnlyProject.id,
          status: "red",
        },
      ],
    });

    const service = new ReportSectionsService(
      repo,
      NOOP_REPORT_SECTIONS_TELEMETRY,
      createNullLogger(),
    );
    // The payload confirms only the staged product. The mark without a stage
    // assignment is a first-class contribution now, so submit fails closed
    // instead of silently dropping it — and no child row is rewritten.
    await expect(
      service.submitSection(
        {
          reportSectionId: testData.section.id,
          version: 1,
          status: "draft",
          confirmed: true,
          projectStatuses: [{ projectId: testData.project.id, status: "green" }],
          items: [
            {
              projectId: testData.project.id,
              type: "current",
              text: "Current work for assigned stage only",
              tag: "feature",
              workflowStatus: "in_progress",
              carriedOver: false,
              stageNames: ["Development"],
            },
          ],
          risks: [],
          decisions: [],
          stageStatuses: [
            {
              projectId: testData.project.id,
              stageId,
              status: "green",
            },
          ],
          activityStatuses: [],
        },
        testData.lead.id,
      ),
    ).rejects.toMatchObject({
      code: "MISSING_TRAFFIC_LIGHT",
      message: "Project Owner metadata only must have a traffic light status.",
    });

    const ownerOnlyStatus = await prisma.projectStatus.findUnique({
      where: {
        reportSectionId_projectId: {
          reportSectionId: testData.section.id,
          projectId: ownerOnlyProject.id,
        },
      },
    });
    expect(expectDefined(ownerOnlyStatus).status).toBe("red");
  });

  it("getSectionById surfaces authorRole + projects[i].ownedStages from StageAssignment", async () => {
    await assignLeadToProject();
    await prisma.stageStatus.create({
      data: {
        reportSectionId: testData.section.id,
        projectId: testData.project.id,
        stageId,
        status: "yellow",
      },
    });

    const result = await repo.getSectionById(testData.section.id);
    expect(result).not.toBeNull();
    // authorRole flows through from User.role.
    expect(expectDefined(result).authorRole).toBe("lead");
    // Owned stages on the project mirror the StageAssignment row.
    const project = expectDefined(expectDefined(result).projects[0]);
    expect(project.ownedStages).toEqual([
      expect.objectContaining({
        stageName: "Development",
        sortOrder: 3,
        status: "yellow",
      }),
    ]);
    // The raw mark stays on the owned stage; a yellow mark no risk explains
    // raises no alarm, so the product itself has no derived status.
    expect(project.trafficLight).toBeNull();
  });

  it("saveSection persists stageNames on Item, Risk and Decision", async () => {
    await assignLeadToProject();
    await prisma.projectStatus.create({
      data: {
        reportSectionId: testData.section.id,
        projectId: testData.project.id,
        status: "green",
      },
    });

    const original = await repo.getSectionById(testData.section.id);
    const modified = {
      ...expectDefined(original),
      items: [
        {
          projectId: testData.project.id,
          type: "current" as const,
          text: "Item with stage",
          tag: "feature",
          workflowStatus: "in_progress" as const,
          carriedOver: false,
          stageNames: ["Development"],
        },
      ],
      risks: [
        {
          projectId: testData.project.id,
          risk: "Risk",
          impact: "Impact",
          mitigation: "Mitigation",
          severity: "blocked" as const,
          stageNames: ["Testing"],
        },
      ],
      decisions: [
        {
          text: "Decision",
          owner: "Owner",
          deadline: null,
          impact: "Impact",
          resolvedAt: null,
          stageNames: ["Design"],
          productId: testData.project.id,
        },
      ],
    };

    const saved = await repo.saveSection(modified, modified.version);
    expect(expectDefined(saved.items[0]).stageNames).toEqual(["Development"]);
    expect(expectDefined(saved.risks[0]).stageNames).toEqual(["Testing"]);
    expect(expectDefined(saved.risks[0]).severity).toBe("blocked");
    expect(expectDefined(saved.decisions[0]).stageNames).toEqual(["Design"]);
  });

  // Own blocked risk on Development floors the empty owned stage to red; raw status stays null.
  it("getSectionById floors trafficLight by an own covering risk on an owned empty stage", async () => {
    await assignLeadToProject();
    await prisma.projectStatus.create({
      data: {
        reportSectionId: testData.section.id,
        projectId: testData.project.id,
        status: "green",
      },
    });
    // No StageStatus row for the owned "Development" stage -> raw status null.
    await prisma.risk.create({
      data: {
        reportSectionId: testData.section.id,
        projectId: testData.project.id,
        risk: "Vendor outage",
        impact: "High",
        mitigation: "Failover",
        severity: "blocked",
        stageNames: ["Development"],
      },
    });

    const section = expectDefined(await repo.getSectionById(testData.section.id));
    const project = expectDefined(
      section.projects.find((p) => p.projectId === testData.project.id),
    );
    expect(project.trafficLight).toBe("red");
    // The raw per-stage status is untouched (no submitted status).
    expect(
      project.ownedStages.find((s) => s.stageName === "Development")?.status ?? null,
    ).toBeNull();
  });

  it("saveSection persists all nested entities and returns updated section", async () => {
    await assignLeadToProject();
    await prisma.projectStatus.create({
      data: {
        reportSectionId: testData.section.id,
        projectId: testData.project.id,
        status: "green",
      },
    });

    const original = await repo.getSectionById(testData.section.id);
    expect(original).not.toBeNull();

    const modified = {
      ...expectDefined(original),
      status: "draft" as const,
      projects: [
        {
          ...expectDefined(expectDefined(original).projects[0]),
          projectId: testData.project.id,
          projectName: "Test Project 1",
          trafficLight: "yellow" as const,
        },
      ],
      items: [
        {
          projectId: testData.project.id,
          type: "current" as const,
          text: "Saved item",
          tag: "bugfix",
          workflowStatus: "done" as const,
          carriedOver: false,
          stageNames: ["Development"],
        },
      ],
      risks: [
        {
          projectId: testData.project.id,
          risk: "Saved risk",
          impact: "Low",
          mitigation: "None needed",
          severity: "at-risk" as const,
          stageNames: ["Development"],
        },
      ],
      decisions: [
        {
          text: "Saved decision",
          owner: "Lead",
          deadline: null,
          impact: "High",
          resolvedAt: null,
          productId: testData.project.id,
          stageNames: ["Development"],
        },
      ],
    };

    const saved = await repo.saveSection(modified, modified.version);

    expect(saved.reportSectionId).toBe(testData.section.id);
    expect(saved.projects).toHaveLength(1);
    expect(expectDefined(saved.projects[0]).trafficLight).toBe("yellow");
    expect(saved.items).toHaveLength(1);
    expect(expectDefined(saved.items[0]).text).toBe("Saved item");
    expect(saved.risks).toHaveLength(1);
    expect(expectDefined(saved.risks[0]).risk).toBe("Saved risk");
    expect(saved.decisions).toHaveLength(1);
    expect(expectDefined(saved.decisions[0]).text).toBe("Saved decision");
  });

  it("saveSection persists Decision.productId and getSectionById returns it", async () => {
    await assignLeadToProject();
    await prisma.projectStatus.create({
      data: {
        reportSectionId: testData.section.id,
        projectId: testData.project.id,
        status: "green",
      },
    });

    const original = await repo.getSectionById(testData.section.id);
    const modified = {
      ...expectDefined(original),
      decisions: [
        {
          text: "Decision with product",
          owner: "Lead",
          deadline: null,
          impact: "High",
          resolvedAt: null,
          productId: testData.project.id,
          stageNames: ["Development"],
        },
      ],
    };

    const saved = await repo.saveSection(modified, modified.version);
    expect(saved.decisions).toHaveLength(1);
    expect(expectDefined(saved.decisions[0]).productId).toBe(testData.project.id);

    const refetched = await repo.getSectionById(testData.section.id);
    expect(expectDefined(refetched).decisions).toHaveLength(1);
    expect(expectDefined(expectDefined(refetched).decisions[0]).productId).toBe(
      testData.project.id,
    );
  });
});
