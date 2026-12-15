import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { PrismaService } from "../../../infrastructure/prisma/prisma.service";
import { expectDefined } from "../../../test-utils/expect-defined.js";
import {
  cleanDatabase,
  createTestPrisma,
  disconnectTestPrisma,
  seedTestData,
  TEST_IDS,
} from "../../../test-utils/prisma-test-helper/prisma-test-helper";
import { RemindersPrismaRepository } from "../reminders-2/reminders.prisma-repository";

const DEADLINE_POLICY_ID = "a0000000-0000-4000-a000-000000000703";
const ESCALATION_POLICY_ID = "a0000000-0000-4000-a000-000000000704";

describe("RemindersPrismaRepository (integration)", () => {
  const prisma = createTestPrisma();
  let repo: RemindersPrismaRepository;
  let testData: Awaited<ReturnType<typeof seedTestData>>;

  beforeAll(() => {
    repo = new RemindersPrismaRepository(prisma as unknown as PrismaService);
  });

  beforeEach(async () => {
    await cleanDatabase();
    testData = await seedTestData(prisma);

    await prisma.reminderPolicy.createMany({
      data: [
        {
          id: DEADLINE_POLICY_ID,
          kind: "deadline",
          offsetMinutes: 540,
          timezone: "Europe/Moscow",
          audience: "LEAD_WITH_DRAFT",
          active: true,
          // The fixture deadline is historical; Prisma's default validFrom is
          // the insertion clock and would make every rule ineligible.
          validFrom: new Date("2026-01-01T00:00:00.000Z"),
        },
        {
          id: ESCALATION_POLICY_ID,
          kind: "escalation",
          offsetMinutes: 660,
          timezone: "UTC",
          audience: "HEAD_OF_LATE",
          active: true,
          validFrom: new Date("2026-01-01T00:00:00.000Z"),
        },
      ],
    });

    await prisma.reminderRule.create({
      data: {
        id: TEST_IDS.reminderRule,
        policyId: DEADLINE_POLICY_ID,
        kind: "deadline",
        fireAt: new Date("2026-04-11T09:00:00.000Z"),
        deadline: expectDefined(testData.report.deadline),
        timezone: "Europe/Moscow",
        status: "active",
        version: 1,
        reportId: testData.report.id,
      },
    });
  });

  afterAll(async () => {
    await cleanDatabase();
    await disconnectTestPrisma();
  });

  const ESC_RULE = "a0000000-0000-4000-a000-000000000620";
  const ESC_NOW = new Date("2026-04-11T13:00:00.000Z");

  async function createEscalationRule(id: string): Promise<void> {
    await prisma.reminderRule.create({
      data: {
        id,
        policyId: ESCALATION_POLICY_ID,
        kind: "escalation",
        fireAt: new Date("2026-04-11T11:00:00.000Z"),
        deadline: expectDefined(testData.report.deadline),
        timezone: "UTC",
        status: "active",
        version: 1,
        reportId: testData.report.id,
      },
    });
  }

  it("escalation: head-less group produces no digest", async () => {
    // group.headUserId stays null from the seed.
    await createEscalationRule(ESC_RULE);

    const due = await repo.findDueEscalationRules(ESC_NOW);

    expect(due.find((r) => r.id === ESC_RULE)).toBeUndefined();
  });

  it("escalation: a deactivated group head produces no digest", async () => {
    await prisma.reportingGroup.update({
      where: { id: TEST_IDS.group },
      data: { headUserId: testData.head.id },
    });
    await prisma.user.update({
      where: { id: testData.head.id },
      data: { isActive: false },
    });
    await createEscalationRule(ESC_RULE);

    const due = await repo.findDueEscalationRules(ESC_NOW);

    expect(due.find((r) => r.id === ESC_RULE)).toBeUndefined();
  });

  it("escalation: an admin-role group head still receives the digest", async () => {
    await prisma.user.update({
      where: { id: testData.head.id },
      data: { role: "admin" },
    });
    await prisma.reportingGroup.update({
      where: { id: TEST_IDS.group },
      data: { headUserId: testData.head.id },
    });
    await createEscalationRule(ESC_RULE);

    const due = await repo.findDueEscalationRules(ESC_NOW);
    const rule = due.find((r) => r.id === ESC_RULE);

    expect(rule?.groups).toHaveLength(1);
    expect(rule?.groups[0]?.head.userId).toBe(testData.head.id);
  });

  it("escalation: one head leading two late groups gets a single digest with both leads", async () => {
    const group2 = "a0000000-0000-4000-a000-000000000092";
    const lead2 = "a0000000-0000-4000-a000-000000000094";
    await prisma.reportingGroup.create({
      data: { id: group2, name: "Group 2" },
    });
    await prisma.user.create({
      data: {
        id: lead2,
        email: "lead2@test.local",
        name: "Test Lead 2",
        lastName: "Test",
        firstName: "Lead2",
        role: "lead",
        samlId: "lead-test-2",
        reportingGroupId: group2,
      },
    });
    await prisma.reportSection.create({
      data: { reportId: testData.report.id, authorId: lead2, status: "draft" },
    });
    // Both groups point at the SAME head — the per-head dedupe key means two
    // digests would collapse and drop one group's leads, so they MUST merge.
    await prisma.reportingGroup.update({
      where: { id: TEST_IDS.group },
      data: { headUserId: testData.head.id },
    });
    await prisma.reportingGroup.update({
      where: { id: group2 },
      data: { headUserId: testData.head.id },
    });
    await createEscalationRule(ESC_RULE);

    const due = await repo.findDueEscalationRules(ESC_NOW);
    const rule = due.find((r) => r.id === ESC_RULE);

    expect(rule?.groups).toHaveLength(1);
    expect(rule?.groups[0]?.lateLeads).toHaveLength(2);
  });
});
