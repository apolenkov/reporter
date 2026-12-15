import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { expectDefined } from "../../../../test-utils/expect-defined.js";
import {
  cleanDatabase,
  createTestPrisma,
  disconnectTestPrisma,
  seedTestData,
  TEST_IDS,
} from "../../../../test-utils/prisma-test-helper/prisma-test-helper";
import { LeadFormConstraintError, LeadFormDomainError } from "../../domain/lead-form-shared.js";
import { LeadFormPrismaRepository } from "./lead-form.prisma-repository";

// BOLA: group-A scope must not read/write group-B section on the same report.
const GROUP_B = "b0000000-0000-4000-8000-00000000000b";
const LEAD_B = "b0000000-0000-4000-8000-0000000000b1";
const SECTION_B = "b0000000-0000-4000-8000-0000000000b3";

const SCOPE_A = {
  author: { reportingGroupId: { in: [TEST_IDS.group] } },
};

describe("lead-form revoke scope (integration)", () => {
  const prisma = createTestPrisma();
  let repo: LeadFormPrismaRepository;
  let testData: Awaited<ReturnType<typeof seedTestData>>;

  beforeEach(async () => {
    await cleanDatabase();
    testData = await seedTestData(prisma);
    repo = new LeadFormPrismaRepository(prisma as never);

    // Group-A section (the seeded one) → submitted.
    await prisma.reportSection.update({
      where: { id: testData.section.id },
      data: { status: "submitted" },
    });

    // Co-locate a submitted group-B section on the SAME report.
    await prisma.reportingGroup.create({
      data: { id: GROUP_B, name: "Group B", description: "Other group" },
    });
    await prisma.user.create({
      data: {
        id: LEAD_B,
        email: "lead-b@test.local",
        name: "Lead B",
        lastName: "B",
        firstName: "Lead",
        role: "lead",
        samlId: "lead-b",
        reportingGroupId: GROUP_B,
      },
    });
    await prisma.reportSection.create({
      data: {
        id: SECTION_B,
        reportId: testData.report.id,
        authorId: LEAD_B,
        status: "submitted",
      },
    });
  });

  afterAll(async () => {
    await cleanDatabase();
    await disconnectTestPrisma();
  });

  it("getSectionByIdScoped denies an out-of-group section but allows in-group", async () => {
    expect(await repo.getSectionByIdScoped(SECTION_B, SCOPE_A)).toBeNull();
    expect(await repo.getSectionByIdScoped(testData.section.id, SCOPE_A)).not.toBeNull();
  });

  it("revokeAllSubmitted with a group-A scope flips only group-A and leaves group-B submitted", async () => {
    const count = await repo.revokeAllSubmitted(testData.report.id, testData.head.id, SCOPE_A);

    expect(count).toBe(1);
    const sectionA = await prisma.reportSection.findUnique({
      where: { id: testData.section.id },
    });
    const sectionB = await prisma.reportSection.findUnique({
      where: { id: SECTION_B },
    });
    expect(expectDefined(sectionA).status).toBe("draft");
    expect(expectDefined(sectionB).status).toBe("submitted");
  });

  it("revokeAllSubmitted with an admin scope ({}) flips every submitted section", async () => {
    const count = await repo.revokeAllSubmitted(testData.report.id, testData.head.id, {});

    expect(count).toBe(2);
    const sectionB = await prisma.reportSection.findUnique({
      where: { id: SECTION_B },
    });
    expect(expectDefined(sectionB).status).toBe("draft");
  });

  it("rejects an individual revoke when the report is archived", async () => {
    await prisma.report.update({
      where: { id: testData.report.id },
      data: { archived: true, periodState: "archived" },
    });

    await expect(
      repo.revokeSectionSubmission(testData.section.id, testData.head.id, SCOPE_A),
    ).rejects.toBeInstanceOf(LeadFormConstraintError);
    await expect(
      prisma.reportSection.findUnique({
        where: { id: testData.section.id },
        select: { status: true },
      }),
    ).resolves.toEqual({ status: "submitted" });
  });

  it("returns zero and leaves all sections unchanged for an archived bulk revoke", async () => {
    await prisma.report.update({
      where: { id: testData.report.id },
      data: { archived: true, periodState: "archived" },
    });

    await expect(repo.revokeAllSubmitted(testData.report.id, testData.head.id, {})).resolves.toBe(
      0,
    );
    await expect(
      prisma.reportSection.findMany({
        where: { reportId: testData.report.id },
        select: { status: true },
        orderBy: { id: "asc" },
      }),
    ).resolves.toEqual([{ status: "submitted" }, { status: "submitted" }]);
  });

  it("rejects a single revoke of an out-of-scope section as not found", async () => {
    const before = await prisma.reportSection.findUnique({
      where: { id: SECTION_B },
    });

    const rejection = repo.revokeSectionSubmission(SECTION_B, testData.head.id, SCOPE_A);
    await expect(rejection).rejects.toBeInstanceOf(LeadFormDomainError);
    await expect(rejection).rejects.toThrow("The target section no longer exists.");

    const after = await prisma.reportSection.findUnique({
      where: { id: SECTION_B },
    });
    expect(expectDefined(after).status).toBe("submitted");
    expect(after).toEqual(before);
  });

  it("revokes an in-scope section through the single path", async () => {
    await expect(
      repo.revokeSectionSubmission(testData.section.id, testData.head.id, SCOPE_A),
    ).resolves.toBeUndefined();

    const sectionA = await prisma.reportSection.findUnique({
      where: { id: testData.section.id },
    });
    const sectionB = await prisma.reportSection.findUnique({
      where: { id: SECTION_B },
    });
    expect(expectDefined(sectionA).status).toBe("draft");
    expect(expectDefined(sectionB).status).toBe("submitted");
  });

  it("revokes any section with an admin scope", async () => {
    await expect(
      repo.revokeSectionSubmission(SECTION_B, testData.head.id, {}),
    ).resolves.toBeUndefined();

    const sectionB = await prisma.reportSection.findUnique({
      where: { id: SECTION_B },
    });
    expect(expectDefined(sectionB).status).toBe("draft");
  });

  it("classifies an in-scope section that is not submitted as a constraint, not as missing", async () => {
    await prisma.reportSection.update({
      where: { id: testData.section.id },
      data: { status: "draft" },
    });

    const rejection = repo.revokeSectionSubmission(testData.section.id, testData.head.id, SCOPE_A);
    await expect(rejection).rejects.toBeInstanceOf(LeadFormConstraintError);
    await expect(rejection).rejects.not.toBeInstanceOf(LeadFormDomainError);
  });
});
