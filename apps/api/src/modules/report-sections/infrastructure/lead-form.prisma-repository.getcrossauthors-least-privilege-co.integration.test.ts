import type { TrafficLightStatus } from "@weeklyreport/shared";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { PrismaService } from "../../../infrastructure/prisma/prisma.service";
import { expectDefined } from "../../../test-utils/expect-defined.js";
import {
  cleanDatabase,
  createTestPrisma,
  disconnectTestPrisma,
  seedTestData,
} from "../../../test-utils/prisma-test-helper";
import { LeadFormPrismaRepository } from "./lead-form.prisma-repository";

describe("LeadFormPrismaRepository (integration)", () => {
  const prisma = createTestPrisma();
  let repo: LeadFormPrismaRepository;
  let testData: Awaited<ReturnType<typeof seedTestData>>;

  beforeAll(() => {
    repo = new LeadFormPrismaRepository(prisma as unknown as PrismaService);
  });

  beforeEach(async () => {
    await cleanDatabase();
    testData = await seedTestData(prisma);
  });

  afterAll(async () => {
    await cleanDatabase();
    await disconnectTestPrisma();
  });

  // Shared stage UUIDs used by the getCrossAuthors describe block.
  const STAGE_DEV_ID = "b0000000-0000-4000-b000-000000000001";
  const STAGE_TESTING_ID = "b0000000-0000-4000-b000-000000000002";

  async function seedCoLead(
    reportId: string,
    opts: {
      risks?: {
        severity: string;
        stageNames: string[];
      }[];
      persistedTestingStatus?: TrafficLightStatus | null;
    } = {},
  ) {
    const coLead = await prisma.user.create({
      data: {
        id: "c0000000-0000-4000-c000-000000000001",
        email: "lead2@test.local",
        name: "Anna Karenina",
        lastName: "Anna",
        firstName: "Karenina",
        role: "lead",
        samlId: "lead-test-2",
        reportingGroupId: testData.head.reportingGroupId,
      },
    });

    // Shared project: testData.lead owns Dev, coLead owns Testing.
    await prisma.stage.createMany({
      data: [
        { id: STAGE_DEV_ID, name: "Dev", sortOrder: 3 },
        { id: STAGE_TESTING_ID, name: "Testing", sortOrder: 5 },
      ],
    });
    await prisma.stageAssignment.createMany({
      data: [
        {
          userId: testData.lead.id,
          stageId: STAGE_DEV_ID,
          projectId: testData.project.id,
        },
        {
          userId: coLead.id,
          stageId: STAGE_TESTING_ID,
          projectId: testData.project.id,
        },
      ],
    });

    const coSection = await prisma.reportSection.create({
      data: {
        reportId,
        authorId: coLead.id,
        status: "draft",
      },
    });

    if (
      opts.persistedTestingStatus !== undefined &&
      opts.persistedTestingStatus !== null
    ) {
      await prisma.stageStatus.create({
        data: {
          reportSectionId: coSection.id,
          projectId: testData.project.id,
          stageId: STAGE_TESTING_ID,
          status: opts.persistedTestingStatus,
        },
      });
    }

    for (const r of opts.risks ?? []) {
      await prisma.risk.create({
        data: {
          reportSectionId: coSection.id,
          projectId: testData.project.id,
          risk: "Co-lead risk",
          impact: "Some impact",
          mitigation: "Mitigation",
          severity: r.severity,
          stageNames: r.stageNames,
        },
      });
    }

    return { coLead, coSection };
  }

  describe("getCrossAuthors — least-privilege co-owned scoping", () => {
    it("excludes a product the caller does NOT co-own", async () => {
      const { coLead } = await seedCoLead(testData.report.id);
      // A second product the co-lead is assigned to but the CALLER is not.
      const otherProject = await prisma.project.create({
        data: {
          id: "a0000000-0000-4000-a000-0000000000c2",
          name: "Caller-not-co-owned",
          leadId: coLead.id,
        },
      });
      await prisma.groupProduct.create({
        data: {
          groupId: expectDefined(testData.lead.reportingGroupId),
          productId: otherProject.id,
        },
      });
      await prisma.stageAssignment.create({
        data: {
          userId: coLead.id,
          stageId: STAGE_TESTING_ID,
          projectId: otherProject.id,
        },
      });

      const rows = await repo.getCrossAuthors(
        testData.report.id,
        testData.lead.id,
      );

      // Only the shared product is returned; the product the caller does not
      // co-own is excluded (pins the `projectId IN myProjectIds` scoping — if a
      // future edit broadened the read, otherProject would leak in here).
      const projectIds = rows.map((r) => r.projectId);
      expect(projectIds).toContain(testData.project.id);
      expect(projectIds).not.toContain(otherProject.id);
    });
  });

  describe("getCrossAuthors — foreign stage status is risk-derived", () => {
    it("persisted red with no covering risk collapses to green (on-track base)", async () => {
      // Co-lead has a persisted red traffic on Testing but no covering risk.
      // deriveForeignStageStatus must return 'green' (touched, no risk → green),
      // which buildCrossAuthorStageMap maps to 'on-track'.
      await seedCoLead(testData.report.id, { persistedTestingStatus: "red" });

      const rows = await repo.getCrossAuthors(
        testData.report.id,
        testData.lead.id,
      );

      const row = expectDefined(rows[0]);
      const testingStage = row.stages.find((s) => s.stageName === "Testing");
      // Stale red traffic with no backing risk → green (not red).
      expect(expectDefined(testingStage).status).toBe("green");
    });

    it.each([
      {
        label:
          "a covering blocked risk colours the stage red (→ blocked in the mapper)",
        severity: "blocked",
        expectedStatus: "red",
      },
      {
        label: "a covering at-risk risk colours the stage yellow (not red)",
        severity: "at-risk",
        expectedStatus: "yellow",
      },
    ] as const)("$label", async ({ severity, expectedStatus }) => {
      await seedCoLead(testData.report.id, {
        risks: [{ severity, stageNames: ["Testing"] }],
      });

      const rows = await repo.getCrossAuthors(
        testData.report.id,
        testData.lead.id,
      );

      const row = expectDefined(rows[0]);
      const testingStage = row.stages.find((s) => s.stageName === "Testing");
      expect(expectDefined(testingStage).status).toBe(expectedStatus);
    });

    it("an item's own workflowStatus (no risk) does NOT colour the stage red", async () => {
      // An item with no covering risk: workflowStatus never colours a stage
      // (only risks do), so the stage stays on the persisted-traffic base (no
      // traffic seeded → null).
      const { coSection } = await seedCoLead(testData.report.id);
      await prisma.item.create({
        data: {
          reportSectionId: coSection.id,
          projectId: testData.project.id,
          type: "current",
          text: "In-progress item",
          tag: "feature",
          workflowStatus: "in_progress",
          stageNames: ["Testing"],
        },
      });

      const rows = await repo.getCrossAuthors(
        testData.report.id,
        testData.lead.id,
      );

      const row = expectDefined(rows[0]);
      const testingStage = row.stages.find((s) => s.stageName === "Testing");
      // No covering risk, no persisted traffic → null (empty).
      expect(expectDefined(testingStage).status).toBeNull();
    });
  });

  // The contract tests mock the repository and so cannot catch a dropped WHERE
  // clause; these cases exercise the live query instead. Clauses:
  // openspec/specs/lead-form-cross-author-scope.
  describe("getCrossAuthorContent — full-content co-ownership filter", () => {
    // Second, NON-shared project the caller is never assigned to.
    const OTHER_PROJECT_ID = "a0000000-0000-4000-a000-000000000200";

    async function seedContent(
      reportSectionId: string,
      projectId: string,
      marker: string,
    ) {
      await prisma.item.create({
        data: {
          reportSectionId,
          projectId,
          type: "current",
          text: `Item-${marker}`,
          tag: "feature",
          workflowStatus: "in_progress",
          stageNames: ["Testing"],
        },
      });
      await prisma.risk.create({
        data: {
          reportSectionId,
          projectId,
          risk: `Risk-${marker}`,
          impact: "Impact",
          mitigation: "Mitigation",
          severity: "at-risk",
          stageNames: ["Testing"],
        },
      });
      await prisma.decision.create({
        data: {
          reportSectionId,
          productId: projectId,
          text: `Decision-${marker}`,
          owner: "Owner",
          impact: "Impact",
          stageNames: ["Testing"],
        },
      });
    }

    it("allows: co-owner's full records on a shared product return with text + full name", async () => {
      const { coLead, coSection } = await seedCoLead(testData.report.id);
      await seedContent(coSection.id, testData.project.id, "shared");

      const { coOwnsShared, rows } = await repo.getCrossAuthorContent(
        testData.report.id,
        testData.lead.id,
      );

      expect(coOwnsShared).toBe(true);
      expect(rows).toHaveLength(1);
      const row = expectDefined(rows[0]);
      // Full name is intentionally exposed on this two-tier authorized read.
      expect(row.authorId).toBe(coLead.id);
      expect(row.authorName).toBe("Anna Karenina");
      expect(row.sharedProductIds).toContain(testData.project.id);
      // Full foreign text crosses the boundary for an authorized co-owner.
      expect(row.items.map((i) => i.text)).toContain("Item-shared");
      expect(row.risks.map((r) => r.risk)).toContain("Risk-shared");
      expect(row.decisions.map((d) => d.text)).toContain("Decision-shared");
    });

    it("self-exclusion: the caller's OWN content never appears in any returned row", async () => {
      // Seed the caller's own content on the shared product, plus a co-lead so
      // coOwnsShared holds. If `userId: { not: userId }` were dropped, the
      // caller's own section would join in and leak back to them.
      const { coSection } = await seedCoLead(testData.report.id);
      await seedContent(coSection.id, testData.project.id, "shared");
      await seedContent(testData.section.id, testData.project.id, "self");

      const { rows } = await repo.getCrossAuthorContent(
        testData.report.id,
        testData.lead.id,
      );

      expect(rows.map((r) => r.authorId)).not.toContain(testData.lead.id);
      const allItemText = rows.flatMap((r) => r.items.map((i) => i.text));
      const allRiskText = rows.flatMap((r) => r.risks.map((r2) => r2.risk));
      const allDecisionText = rows.flatMap((r) =>
        r.decisions.map((d) => d.text),
      );
      expect(allItemText).not.toContain("Item-self");
      expect(allRiskText).not.toContain("Risk-self");
      expect(allDecisionText).not.toContain("Decision-self");
    });

    it("co-ownership scope: a co-owner's content on a NON-shared product is filtered out", async () => {
      // The co-lead authors content on BOTH the shared product and one the
      // CALLER is not assigned to. Only shared-product records may cross; the
      // unshared assignment makes `projectId: { in: myProjectIds }` load-bearing.
      const OTHER_STAGE_ID = "b0000000-0000-4000-b000-000000000009";
      const { coLead, coSection } = await seedCoLead(testData.report.id);
      await prisma.project.create({
        data: {
          id: OTHER_PROJECT_ID,
          name: "Unshared Project",
          leadId: testData.lead.id,
        },
      });
      await prisma.groupProduct.create({
        data: {
          groupId: expectDefined(testData.lead.reportingGroupId),
          productId: OTHER_PROJECT_ID,
        },
      });
      // Co-lead is assigned to the unshared product; the caller is NOT. Without
      // the `projectId: { in: myProjectIds }` clause this assignment would enter
      // the co-lead's shared set and leak the unshared records.
      await prisma.stage.create({
        data: { id: OTHER_STAGE_ID, name: "Design", sortOrder: 1 },
      });
      await prisma.stageAssignment.create({
        data: {
          userId: coLead.id,
          stageId: OTHER_STAGE_ID,
          projectId: OTHER_PROJECT_ID,
        },
      });
      await seedContent(coSection.id, testData.project.id, "shared");
      await seedContent(coSection.id, OTHER_PROJECT_ID, "unshared");

      const { rows } = await repo.getCrossAuthorContent(
        testData.report.id,
        testData.lead.id,
      );

      const row = expectDefined(rows[0]);
      expect(row.sharedProductIds).toEqual([testData.project.id]);
      const allItemText = rows.flatMap((r) => r.items.map((i) => i.text));
      const allRiskText = rows.flatMap((r) => r.risks.map((r2) => r2.risk));
      const allDecisionText = rows.flatMap((r) =>
        r.decisions.map((d) => d.text),
      );
      expect(allItemText).toContain("Item-shared");
      expect(allItemText).not.toContain("Item-unshared");
      expect(allRiskText).not.toContain("Risk-unshared");
      expect(allDecisionText).not.toContain("Decision-unshared");
    });

    it("archived guard: an archived shared product denies the read (coOwnsShared:false, [])", async () => {
      // The only shared product is archived: the `project: { archived: false }`
      // clause must drop it from the co-ownership scope, so the caller co-owns
      // nothing shared and the read is denied (else archived content leaks).
      const { coSection } = await seedCoLead(testData.report.id);
      await seedContent(coSection.id, testData.project.id, "shared");
      await prisma.project.update({
        where: { id: testData.project.id },
        data: { archived: true },
      });

      const { coOwnsShared, rows } = await repo.getCrossAuthorContent(
        testData.report.id,
        testData.lead.id,
      );

      expect(coOwnsShared).toBe(false);
      expect(rows).toEqual([]);
    });

    it("no assignments: a caller with no stage assignments co-owns nothing ([], coOwnsShared:false)", async () => {
      // testData.lead has no stageAssignment rows (cleanDatabase ran), and no
      // seedCoLead call added any. The early `myProjectIds.length === 0` guard
      // returns denied without touching foreign sections.
      const { coOwnsShared, rows } = await repo.getCrossAuthorContent(
        testData.report.id,
        testData.lead.id,
      );

      expect(coOwnsShared).toBe(false);
      expect(rows).toEqual([]);
    });
  });
});
