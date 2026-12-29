import { composeName } from "@weeklyreport/shared";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { expectDefined } from "../../../test-utils/expect-defined.js";
import { createPauseGate, pauseBeforeTransaction } from "../../../test-utils/paused-prisma.js";
import {
  cleanDatabase,
  createTestPrisma,
  disconnectTestPrisma,
  publishedSnapshotFixture,
  seedTestData,
} from "../../../test-utils/prisma-test-helper/prisma-test-helper";
import { ensureLeadSection } from "../../report-sections/index.js";
import { AdminPrismaRepository } from "../admin/admin.prisma-repository";
import {
  AdminGroupProductConflictError,
  AdminUserConflictError,
} from "../admin-reopen-request-lifecycle/admin-shared";

describe("AdminPrismaRepository (integration) — targeted writes & concurrency", () => {
  const prisma = createTestPrisma();
  const repo = new AdminPrismaRepository(prisma as never);
  // Re-seeded per test after cleanDatabase, so the binding has to be mutable.
  let testData: Awaited<ReturnType<typeof seedTestData>>;

  beforeEach(async () => {
    await cleanDatabase();
    testData = await seedTestData(prisma);
  });

  afterAll(async () => {
    try {
      await cleanDatabase();
    } finally {
      await disconnectTestPrisma();
    }
  });
  const SECOND_PROJECT_ID = "a0000000-0000-4000-a000-000000000200";
  const SECOND_RULE_ID = "a0000000-0000-4000-a000-000000000620";
  const SECOND_POLICY_ID = "a0000000-0000-4000-a000-000000000621";
  const JIT_USER_ID = "a0000000-0000-4000-a000-0000000000aa";

  const jitUserData = {
    id: JIT_USER_ID,
    email: "jit@test.local",
    name: "JIT User",
    lastName: "Jit",
    firstName: "User",
    role: "lead" as const,
    samlId: "jit-test",
  };

  it.each([
    { name: "existing", newProject: false },
    { name: "new", newProject: true },
  ])(
    "refuses an inactive desired lead for a $name product without changing persisted assignment",
    async ({ newProject }) => {
      const inactive = await prisma.user.create({
        data: {
          ...jitUserData,
          reportingGroupId: testData.lead.reportingGroupId,
          isActive: false,
        },
      });
      const projectId = newProject ? SECOND_PROJECT_ID : testData.project.id;
      const readAssignment = async () => ({
        project: await prisma.project.findUnique({
          where: { id: projectId },
          include: { leads: true },
        }),
        statuses: await prisma.projectStatus.findMany({
          where: { projectId },
          orderBy: { id: "asc" },
        }),
        desiredLead: await prisma.user.findUniqueOrThrow({
          where: { id: inactive.id },
        }),
      });
      const before = await readAssignment();
      await expect(
        repo.upsertProject({
          id: projectId,
          name: "C0647 rejected inactive assignment",
          archived: false,
          leadId: inactive.id,
          leadName: inactive.name,
        }),
      ).rejects.toBeInstanceOf(AdminGroupProductConflictError);
      expect(await readAssignment()).toEqual(before);
    },
  );

  it.each([
    {
      operation: "rename",
      archived: false,
      name: "C0647 renamed inactive-owned product",
    },
    {
      operation: "Restore",
      archived: true,
      name: "C0647 archived inactive-owned product",
    },
  ])(
    "allows targeted $operation with the unchanged inactive owner and never reactivates that user",
    async ({ archived, name }) => {
      const ownerBefore = await prisma.user.update({
        where: { id: testData.lead.id },
        data: { isActive: false },
      });
      await prisma.project.update({
        where: { id: testData.project.id },
        data: { archived, name: archived ? name : testData.project.name },
      });
      await repo.upsertProject({
        id: testData.project.id,
        name,
        archived: false,
        leadId: testData.lead.id,
        leadName: testData.lead.name,
      });
      expect(
        await prisma.project.findUniqueOrThrow({
          where: { id: testData.project.id },
          include: { leads: { select: { leadId: true } } },
        }),
      ).toMatchObject({
        name,
        archived: false,
        leads: [{ leadId: testData.lead.id }],
      });
      expect(
        await prisma.user.findUniqueOrThrow({
          where: { id: testData.lead.id },
        }),
      ).toEqual(ownerBefore);
    },
  );

  it("saveSnapshot is additive-only: rows absent from the payload survive", async () => {
    // Capture the snapshot, then insert rows that are NOT part of it.
    const snapshot = await repo.getSnapshot();
    const extraUser = await prisma.user.create({
      data: {
        ...jitUserData,
        reportingGroupId: testData.lead.reportingGroupId,
      },
    });
    const extraProject = await prisma.project.create({
      data: {
        id: SECOND_PROJECT_ID,
        name: "Extra",
        leads: { create: { leadId: testData.lead.id } },
      },
    });
    await prisma.reminderPolicy.create({
      data: {
        id: SECOND_POLICY_ID,
        kind: "deadline",
        offsetMinutes: -1440,
        timezone: "Europe/Moscow",
        audience: "LEAD_WITH_DRAFT",
        active: true,
        validFrom: new Date("2026-01-01T00:00:00.000Z"),
      },
    });
    const extraRule = await prisma.reminderRule.create({
      data: {
        id: SECOND_RULE_ID,
        policyId: SECOND_POLICY_ID,
        kind: "deadline",
        fireAt: new Date("2026-04-11T09:00:00.000Z"),
        deadline: expectDefined(testData.report.deadline),
        timezone: "Europe/Moscow",
        status: "active",
        version: 1,
        reportId: testData.report.id,
      },
    });

    // Restoring the older snapshot must NOT delete/archive the absent rows.
    await repo.saveSnapshot(snapshot);

    expect(await prisma.user.findUnique({ where: { id: extraUser.id } })).not.toBeNull();
    const proj = expectDefined(await prisma.project.findUnique({ where: { id: extraProject.id } }));
    expect(proj.archived).toBe(false);
    expect(await prisma.reminderRule.findUnique({ where: { id: extraRule.id } })).not.toBeNull();
  });

  it("reconciles only editable project statuses during a snapshot lead restore", async () => {
    const leadBId = "a0000000-0000-4000-a000-0000000000b1";
    const publishedReportId = "a0000000-0000-4000-a000-0000000000b2";
    const archivedReportId = "a0000000-0000-4000-a000-0000000000b3";
    const publishedAt = new Date("2026-04-12T10:00:00.000Z");
    await prisma.user.create({
      data: {
        id: leadBId,
        email: "lead2@test.local",
        name: "Test Lead 2",
        lastName: "Test",
        firstName: "Lead 2",
        role: "lead",
        samlId: "lead-test-2",
        reportingGroupId: testData.lead.reportingGroupId,
      },
    });
    const [published, archived] = await prisma.$transaction([
      prisma.report.create({
        data: {
          id: publishedReportId,
          periodStart: new Date("2026-04-14"),
          periodEnd: new Date("2026-04-20"),
          deadline: new Date("2026-04-18"),
          status: "published",
          periodStatus: "published",
          periodState: "published",
          publishedAt,
          publishedSnapshot: publishedSnapshotFixture({
            reportId: publishedReportId,
            periodStart: "2026-04-14",
            periodEnd: "2026-04-20",
            deadline: "2026-04-18",
            publishedAt,
          }),
        },
      }),
      prisma.report.create({
        data: {
          id: archivedReportId,
          periodStart: new Date("2026-04-21"),
          periodEnd: new Date("2026-04-27"),
          deadline: new Date("2026-04-25"),
          status: "draft",
          periodStatus: "open",
          periodState: "archived",
          archived: true,
        },
      }),
    ]);
    const publishedA = await prisma.reportSection.create({
      data: { reportId: published.id, authorId: testData.lead.id },
    });
    const archivedA = await prisma.reportSection.create({
      data: { reportId: archived.id, authorId: testData.lead.id },
    });
    await prisma.projectStatus.createMany({
      data: [
        {
          reportSectionId: testData.section.id,
          projectId: testData.project.id,
          status: "red",
        },
        {
          reportSectionId: publishedA.id,
          projectId: testData.project.id,
          status: "red",
        },
        {
          reportSectionId: archivedA.id,
          projectId: testData.project.id,
          status: "red",
        },
      ],
    });
    const editableB = await prisma.reportSection.create({
      data: { reportId: testData.report.id, authorId: leadBId },
    });

    const snapshot = await repo.getSnapshot();
    await repo.saveSnapshot({
      ...snapshot,
      projects: snapshot.projects.map((project) =>
        project.id === testData.project.id
          ? { ...project, leadId: leadBId, leadName: "Test Lead 2" }
          : project,
      ),
    });

    for (const section of [testData.section, editableB, publishedA, archivedA]) {
      const changed = section.reportId === testData.report.id;
      await expect(
        prisma.reportSection.findUnique({ where: { id: section.id } }),
      ).resolves.toMatchObject({ version: section.version + Number(changed) });
    }
    await expect(
      prisma.projectStatus.findUnique({
        where: {
          reportSectionId_projectId: {
            reportSectionId: testData.section.id,
            projectId: testData.project.id,
          },
        },
      }),
    ).resolves.toBeNull();
    await expect(
      prisma.projectStatus.findUnique({
        where: {
          reportSectionId_projectId: {
            reportSectionId: editableB.id,
            projectId: testData.project.id,
          },
        },
      }),
    ).resolves.toMatchObject({ status: null });
    await expect(
      prisma.projectStatus.findUnique({
        where: {
          reportSectionId_projectId: {
            reportSectionId: publishedA.id,
            projectId: testData.project.id,
          },
        },
      }),
    ).resolves.toMatchObject({ status: "red" });
    await expect(
      prisma.projectStatus.findUnique({
        where: {
          reportSectionId_projectId: {
            reportSectionId: archivedA.id,
            projectId: testData.project.id,
          },
        },
      }),
    ).resolves.toMatchObject({ status: "red" });
  });

  it("preserves submitted work and does not bump an unchanged assignment twice", async () => {
    const { section, project, lead } = testData;
    const submitted = await prisma.reportSection.update({
      where: { id: section.id },
      data: { status: "submitted", submittedAt: new Date() },
    });
    const row = await prisma.projectStatus.create({
      data: { reportSectionId: section.id, projectId: project.id, status: "red" },
    });
    const next = await prisma.user.create({
      data: { ...jitUserData, reportingGroupId: lead.reportingGroupId },
    });
    const draft = await prisma.reportSection.create({
      data: { reportId: section.reportId, authorId: next.id },
    });
    const assignment = {
      id: project.id,
      name: project.name,
      archived: false,
      leadId: next.id,
      leadName: next.name,
    };
    await repo.upsertProject(assignment);
    await repo.upsertProject(assignment);
    await expect(prisma.reportSection.findUnique({ where: { id: section.id } })).resolves.toEqual(
      submitted,
    );
    await expect(prisma.projectStatus.findUnique({ where: { id: row.id } })).resolves.toEqual(row);
    await expect(
      prisma.reportSection.findUnique({ where: { id: draft.id } }),
    ).resolves.toMatchObject({ version: draft.version + 1 });
  });

  it.each(["assignment-first", "provisioning-first"] as const)(
    "does not deadlock when project assignment overlaps first section provisioning (%s)",
    async (order) => {
      const leadBId = "a0000000-0000-4000-8000-0000000002b1";
      await prisma.user.create({
        data: {
          id: leadBId,
          email: "deadlock-lead-b@test.local",
          name: "Deadlock Lead B",
          lastName: "Lead",
          firstName: "B",
          role: "lead",
          samlId: "deadlock-lead-b",
          reportingGroupId: testData.lead.reportingGroupId,
        },
      });
      await prisma.reportSection.delete({ where: { id: testData.section.id } });

      if (order === "provisioning-first") {
        await ensureLeadSection(prisma, testData.report.id, testData.lead.id);
        await prisma.reportSection.deleteMany({
          where: { reportId: testData.report.id },
        });
      }
      // The status graph is globally serialized. Pause before opening the
      // assignment transaction so the test can choose which writer acquires
      // that lane first without holding it while another writer waits.
      const assignmentGate = createPauseGate();
      const assignmentPrisma = pauseBeforeTransaction(prisma, assignmentGate.pause);
      const assignmentRepository = new AdminPrismaRepository(assignmentPrisma as never);
      const assignment = () =>
        assignmentRepository.upsertProject({
          id: testData.project.id,
          name: testData.project.name,
          archived: false,
          leadId: leadBId,
          leadName: "Deadlock Lead B",
        });
      const assignmentPromise = assignment();
      const newReportId = "a0000000-0000-4000-8000-0000000002b2";
      await prisma.report.create({
        data: {
          id: newReportId,
          periodStart: new Date("2026-05-04"),
          periodEnd: new Date("2026-05-10"),
          deadline: new Date("2026-05-08"),
          status: "draft",
          periodStatus: "open",
          periodState: "open",
        },
      });
      await assignmentGate.paused;
      const provision = () => ensureLeadSection(prisma, newReportId, testData.lead.id);
      let provisioningPromise: ReturnType<typeof provision>;
      if (order === "assignment-first") {
        assignmentGate.release();
        await assignmentPromise;
        provisioningPromise = provision();
      } else {
        provisioningPromise = provision();
        await provisioningPromise;
        assignmentGate.release();
      }
      await expect(Promise.all([assignmentPromise, provisioningPromise])).resolves.toBeDefined();

      const currentSection = await prisma.reportSection.findUnique({
        where: {
          reportId_authorId: {
            reportId: testData.report.id,
            authorId: testData.lead.id,
          },
        },
        select: { id: true },
      });
      // The fixture deliberately removes the original section. The only
      // first-provisioning write in this race targets the newly created report.
      expect(currentSection).toBeNull();
      await expect(
        prisma.project.findUnique({
          where: { id: testData.project.id },
          select: { leads: { select: { leadId: true } } },
        }),
      ).resolves.toEqual({ leads: [{ leadId: leadBId }] });
      const newSection = await prisma.reportSection.findUniqueOrThrow({
        where: {
          reportId_authorId: {
            reportId: newReportId,
            authorId: testData.lead.id,
          },
        },
        select: { id: true },
      });
      await expect(
        prisma.projectStatus.count({
          where: {
            reportSectionId: newSection.id,
            projectId: testData.project.id,
          },
        }),
      ).resolves.toBe(0);
    },
  );

  it("targeted upsertUser recomputes a drifted name from the structured parts", async () => {
    // Targeted user writes recompute the denormalized name from structured
    // parts, preserving the `name === composeName(parts)` invariant.
    await repo.upsertUser({
      id: testData.lead.id,
      email: "lead1@test.local",
      name: "TOTALLY WRONG DISPLAY NAME",
      lastName: "Иванов",
      firstName: "Пётр",
      middleName: "Сергеевич",
      position: null,
      role: "lead",
      reportingGroupId: testData.lead.reportingGroupId,
      isActive: true,
    });

    const expected = composeName({
      lastName: "Иванов",
      firstName: "Пётр",
      middleName: "Сергеевич",
    });
    const row = expectDefined(await prisma.user.findUnique({ where: { id: testData.lead.id } }));
    expect(row.name).toBe(expected);
    expect(row.name).not.toBe("TOTALLY WRONG DISPLAY NAME");
  });

  it("upsertUser preserves samlId when an admin changes the email", async () => {
    const id = "a0000000-0000-4000-a000-0000000000ab";
    const originalEmail = "create-only-identity@test.local";
    const user = {
      id,
      email: originalEmail,
      name: "Create Only",
      lastName: "Create",
      firstName: "Only",
      middleName: null,
      position: null,
      role: "viewer" as const,
      reportingGroupId: null,
      isActive: true,
    };

    await repo.upsertUser(user);
    const created = expectDefined(await prisma.user.findUnique({ where: { id } }));

    await repo.upsertUser({ ...user, email: "updated-email@test.local" });

    const updated = expectDefined(await prisma.user.findUnique({ where: { id } }));
    expect(updated.email).toBe("updated-email@test.local");
    expect(updated.samlId).toBe(created.samlId);
    expect(updated.samlId).toBe(originalEmail);
  });

  it("upsertUser reports one typed conflict for concurrent identity creation", async () => {
    const email = "concurrent-identity@test.local";
    const user = {
      email,
      name: "Concurrent Identity",
      lastName: "Concurrent",
      firstName: "Identity",
      middleName: null,
      position: null,
      role: "viewer" as const,
      reportingGroupId: null,
      isActive: true,
    };
    const results = await Promise.allSettled([
      repo.upsertUser({
        ...user,
        id: "a0000000-0000-4000-a000-0000000000ac",
      }),
      repo.upsertUser({
        ...user,
        id: "a0000000-0000-4000-a000-0000000000ad",
      }),
    ]);

    expect(results.filter(({ status }) => status === "fulfilled")).toHaveLength(1);
    const rejected = expectDefined(results.find(({ status }) => status === "rejected"));
    expect(rejected.status).toBe("rejected");
    if (rejected.status === "rejected") {
      expect(rejected.reason).toBeInstanceOf(AdminUserConflictError);
    }
    expect(await prisma.user.count({ where: { email } })).toBe(1);
  });
});
