import { randomUUID } from "node:crypto";

import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { expectDefined } from "../../../test-utils/expect-defined.js";
import {
  cleanDatabase,
  createTestPrisma,
  disconnectTestPrisma,
  publishedSnapshotFixture,
  seedTestData,
  TEST_IDS,
} from "../../../test-utils/prisma-test-helper/prisma-test-helper";
import { AdminPrismaRepository } from "./admin.prisma-repository";

describe("AdminPrismaRepository (integration)", () => {
  const prisma = createTestPrisma();
  const repo = new AdminPrismaRepository(prisma as never);
  // Re-seeded per test after cleanDatabase, so the binding has to be mutable.
  let testData: Awaited<ReturnType<typeof seedTestData>>;

  beforeEach(async () => {
    await cleanDatabase();
    testData = await seedTestData(prisma);
  });

  type PublishedSnapshotOverrides = Pick<
    Parameters<typeof publishedSnapshotFixture>[0],
    "publishedAt"
  > &
    Partial<
      Omit<
        Parameters<typeof publishedSnapshotFixture>[0],
        "reportId" | "periodStart" | "periodEnd" | "publishedAt"
      >
    >;
  const publishedSnapshot = (overrides: PublishedSnapshotOverrides) =>
    publishedSnapshotFixture({
      reportId: testData.report.id,
      periodStart: testData.report.periodStart,
      periodEnd: testData.report.periodEnd,
      ...overrides,
    });

  afterAll(async () => {
    await cleanDatabase();
    await disconnectTestPrisma();
  });

  // Group<->Product baseline: the seed already owns the seeded project with
  // the seeded group via Project.groupId, so these mutations start non-empty.

  it("attachProductToGroup is idempotent and detach removes the edge", async () => {
    // Ownership lives on Project.groupId; clear it so this scenario starts
    // with an unattached product.
    await prisma.project.update({ where: { id: testData.project.id }, data: { groupId: null } });
    const leadGroupId = expectDefined(testData.lead.reportingGroupId);

    const attached = await repo.attachProductToGroup({
      groupId: leadGroupId,
      productId: testData.project.id,
    });
    expect(attached.groupId).toBe(leadGroupId);
    expect(attached.productId).toBe(testData.project.id);

    // Re-attach returns the same logical row (same tuple) — idempotent.
    const reattached = await repo.attachProductToGroup({
      groupId: leadGroupId,
      productId: testData.project.id,
    });
    expect(reattached.id).toBe(attached.id);

    // listProductGroups and listGroupProducts reflect the edge.
    const groupsForProduct = await repo.listProductGroups(testData.project.id);
    expect(groupsForProduct.map((g) => g.id)).toContain(leadGroupId);

    const productsForGroup = await repo.listGroupProducts(leadGroupId);
    expect(productsForGroup.map((p) => p.id)).toContain(testData.project.id);

    // Detach is a no-op safe operation.
    await repo.detachProductFromGroup({
      groupId: leadGroupId,
      productId: testData.project.id,
    });
    await repo.detachProductFromGroup({
      groupId: leadGroupId,
      productId: testData.project.id,
    });

    const after = await repo.listProductGroups(testData.project.id);
    expect(after.map((g) => g.id)).not.toContain(leadGroupId);
  });

  it("attachProductToGroup resolves two concurrent first-attaches to one row", async () => {
    await prisma.project.update({ where: { id: testData.project.id }, data: { groupId: null } });
    const input = {
      groupId: expectDefined(testData.lead.reportingGroupId),
      productId: testData.project.id,
    };

    const [first, second] = await Promise.all([
      repo.attachProductToGroup(input),
      repo.attachProductToGroup(input),
    ]);

    expect(second.id).toBe(first.id);
    const rows = await prisma.project.findMany({
      where: { id: input.productId, groupId: input.groupId },
    });
    expect(rows).toHaveLength(1);
    expect(expectDefined(rows[0]).id).toBe(first.id);
  });

  it("listProductGroupOwnership resolves owners for many products in one call", async () => {
    await prisma.project.update({ where: { id: testData.project.id }, data: { groupId: null } });
    const leadGroupId = expectDefined(testData.lead.reportingGroupId);
    const unownedId = randomUUID();
    await prisma.project.create({
      data: {
        id: unownedId,
        name: "Unowned integration product",
        leads: { create: { leadId: testData.lead.id } },
      },
    });

    await repo.attachProductToGroup({
      groupId: leadGroupId,
      productId: testData.project.id,
    });

    const ownership = await repo.listProductGroupOwnership([testData.project.id, unownedId]);

    // One entry per requested id, in request order; owned product carries its
    // group, unowned product carries null (never omitted).
    expect(ownership.map((row) => row.productId)).toEqual([testData.project.id, unownedId]);
    const owned = ownership.find((row) => row.productId === testData.project.id);
    expect(owned?.group?.id).toBe(leadGroupId);
    const unowned = ownership.find((row) => row.productId === unownedId);
    expect(unowned?.group).toBeNull();
  });

  // getSnapshot → saveSnapshot must preserve the full governed lifecycle set
  // (period-dual-state). CREATE-branch cases delete the row first.

  it("re-creates a published period with its full lifecycle, not flattened", async () => {
    const publishedAt = new Date("2026-04-12T10:00:00.000Z");
    // Promote the seeded period to a fully-published lifecycle state.
    await prisma.report.update({
      where: { id: testData.report.id },
      data: {
        status: "published",
        periodState: "published",
        periodStatus: "published",
        archived: false,
        autoPublished: true,
        publishedAt,
        publishedById: testData.head.id,
        publishedSnapshot: publishedSnapshot({
          publishedAt,
          publishedById: testData.head.id,
          deadline: testData.report.deadline,
        }),
      },
    });

    const snapshot = await repo.getSnapshot();
    // Drop the row so the restore must re-CREATE it (the buggy branch). Its
    // section FK goes first.
    await prisma.reportSection.deleteMany({
      where: { reportId: testData.report.id },
    });
    await prisma.report.delete({ where: { id: testData.report.id } });

    // Full-snapshot restore (users included) so the publishedById FK resolves.
    await repo.saveSnapshot(snapshot);

    const restored = expectDefined(
      await prisma.report.findUnique({ where: { id: testData.report.id } }),
    );
    expect(restored.status).toBe("published");
    expect(restored.periodStatus).toBe("published"); // viewer-visible
    expect(restored.periodState).toBe("published"); // NOT the default 'open'
    expect(restored.archived).toBe(false);
    expect(restored.autoPublished).toBe(true);
    expect(restored.publishedAt?.toISOString()).toBe(publishedAt.toISOString());
    expect(restored.publishedById).toBe(testData.head.id);
  });

  it("re-creates a reopened period keeping its three distinct values", async () => {
    const reopenedAt = new Date("2026-04-20T09:00:00.000Z");
    // A reopened period is the canonical legitimately-divergent row.
    const reopened = await prisma.report.create({
      data: {
        id: TEST_IDS.targetReport,
        periodStart: new Date("2026-04-14"),
        periodEnd: new Date("2026-04-20"),
        deadline: new Date("2026-04-18"),
        status: "published",
        periodState: "open",
        periodStatus: "reopened",
        archived: false,
        publishedAt: new Date("2026-04-19T10:00:00.000Z"),
        publishedById: testData.head.id,
        reopenedAt,
        publishedSnapshot: publishedSnapshotFixture({
          reportId: TEST_IDS.targetReport,
          periodStart: "2026-04-14T00:00:00.000Z",
          periodEnd: "2026-04-20T00:00:00.000Z",
          publishedAt: "2026-04-19T10:00:00.000Z",
          publishedById: testData.head.id,
          deadline: "2026-04-18T00:00:00.000Z",
        }),
      },
    });

    const snapshot = await repo.getSnapshot();
    // No section on this row — delete it directly so the restore re-CREATEs it.
    await prisma.report.delete({ where: { id: reopened.id } });

    await repo.saveSnapshot(snapshot);

    const restored = expectDefined(await prisma.report.findUnique({ where: { id: reopened.id } }));
    // Deriving any machine from another would flatten the row: status from
    // periodState='open' would flip status to "draft"; periodStatus would
    // default to "open", losing the reopen flavour. The restore must NOT.
    expect(restored.status).toBe("published");
    expect(restored.periodState).toBe("open");
    expect(restored.periodStatus).toBe("reopened");
    expect(restored.reopenedAt?.toISOString()).toBe(reopenedAt.toISOString());
  });

  it("repairs a divergent live period via the update branch", async () => {
    // Capture a healthy published row, then corrupt the live row before restore;
    // the update branch must overwrite the full governed set.
    await prisma.report.update({
      where: { id: testData.report.id },
      data: {
        status: "published",
        periodState: "published",
        periodStatus: "published",
        publishedAt: new Date("2026-04-13T15:00:00.000Z"),
        publishedSnapshot: publishedSnapshot({
          publishedAt: new Date("2026-04-13T15:00:00.000Z"),
          deadline: testData.report.deadline,
        }),
      },
    });

    const snapshot = await repo.getSnapshot();

    // Corrupt the persisted lifecycle (row still exists → update branch).
    await prisma.report.update({
      where: { id: testData.report.id },
      data: {
        status: "published",
        periodState: "open",
        periodStatus: "reopened",
        reopenedAt: new Date("2026-04-14T09:00:00.000Z"),
      },
    });

    await repo.saveSnapshot(snapshot);

    const restored = expectDefined(
      await prisma.report.findUnique({ where: { id: testData.report.id } }),
    );
    expect(restored.periodState).toBe("published");
    expect(restored.periodStatus).toBe("published");
  });
});
