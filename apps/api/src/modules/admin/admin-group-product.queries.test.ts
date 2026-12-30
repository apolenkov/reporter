import { describe, expect, it, vi } from "vitest";

import type { PrismaService } from "../../infrastructure/prisma/prisma.service.js";
import { attachProductToGroup, listGroupProducts } from "./admin-group-product.queries.js";
import { AdminGroupProductConflictError } from "./admin-reopen-request-lifecycle/admin-shared.js";

const OWNER_GROUP = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const OTHER_GROUP = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const PRODUCT_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const LIST_GROUP = "abababab-abab-4bab-8bab-abababababab";
const NO_LEAD_PRODUCT = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const SOLO_LEAD_PRODUCT = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const DUO_LEAD_PRODUCT = "ffffffff-ffff-4fff-8fff-ffffffffffff";
const LEAD_A = "11111111-1111-4111-8111-111111111111";
const LEAD_B = "22222222-2222-4222-8222-222222222222";

function prismaWith(
  existing: { groupId: string },
  groupRow: { name: string } | null,
): PrismaService {
  const tx = {
    $queryRaw: vi.fn().mockResolvedValue([{ id: "lead-1" }]),
    project: {
      findUnique: vi.fn().mockResolvedValue({
        id: PRODUCT_ID,
        ...existing,
        leads: [{ lead: { id: "lead-1", role: "lead", reportingGroupId: OWNER_GROUP } }],
      }),
    },
    reportingGroup: {
      findUnique: vi.fn().mockResolvedValue(groupRow),
    },
  };
  return {
    $transaction: vi.fn((operation: (client: typeof tx) => unknown) =>
      Promise.resolve(operation(tx)),
    ),
  } as unknown as PrismaService;
}

describe("attachProductToGroup — ownership-conflict naming", () => {
  it("names the owning group when its row exists", async () => {
    const prisma = prismaWith({ groupId: OWNER_GROUP }, { name: "Test Group" });

    await expect(
      attachProductToGroup(prisma, {
        groupId: OTHER_GROUP,
        productId: PRODUCT_ID,
      }),
    ).rejects.toThrow(/already attached to Test Group/);
  });

  it("fails loud when the owning group's row is missing (never fabricates 'another group')", async () => {
    const prisma = prismaWith({ groupId: OWNER_GROUP }, null);
    const attempt = attachProductToGroup(prisma, {
      groupId: OTHER_GROUP,
      productId: PRODUCT_ID,
    });

    await expect(attempt).rejects.toBeInstanceOf(AdminGroupProductConflictError);
    await expect(attempt).rejects.toThrow(
      /already attached to group aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/,
    );
    await expect(attempt).rejects.toThrow(/group's row is missing/);
  });

  it("reports a never-existing product as a typed conflict, not a raw Prisma error", async () => {
    const tx = { project: { findUnique: vi.fn().mockResolvedValue(null) } };
    const prisma = {
      $transaction: vi.fn((operation: (client: typeof tx) => unknown) =>
        Promise.resolve(operation(tx)),
      ),
    } as unknown as PrismaService;

    await expect(
      attachProductToGroup(prisma, {
        groupId: OTHER_GROUP,
        productId: PRODUCT_ID,
      }),
    ).rejects.toBeInstanceOf(AdminGroupProductConflictError);
  });
});

// The compact AdminProject row: exactly one lead keeps the legacy leadId/
// leadName pair; zero or several leads get leadIds without that pair.
describe("listGroupProducts — zero, one and two leads in one group", () => {
  it("keeps every product id with the contract-matching lead fields", async () => {
    const updatedAt = new Date("2026-12-29T10:00:00.000Z");
    const findMany = vi.fn().mockResolvedValue([
      {
        id: NO_LEAD_PRODUCT,
        name: "Alpha",
        archived: false,
        createdAt: updatedAt,
        updatedAt,
        groupId: LIST_GROUP,
        leads: [],
      },
      {
        id: SOLO_LEAD_PRODUCT,
        name: "Beta",
        archived: false,
        createdAt: updatedAt,
        updatedAt,
        groupId: LIST_GROUP,
        leads: [{ leadId: LEAD_A, lead: { id: LEAD_A, name: "Lead A" } }],
      },
      {
        id: DUO_LEAD_PRODUCT,
        name: "Gamma",
        archived: false,
        createdAt: updatedAt,
        updatedAt,
        groupId: LIST_GROUP,
        leads: [
          { leadId: LEAD_A, lead: { id: LEAD_A, name: "Lead A" } },
          { leadId: LEAD_B, lead: { id: LEAD_B, name: "Lead B" } },
        ],
      },
    ]);
    const prisma = { project: { findMany } } as unknown as PrismaService;

    // toStrictEqual also proves: no throw, every id kept, and the
    // leadIds rows carry no leadId/leadName while the single-lead row
    // carries no leadIds.
    await expect(listGroupProducts(prisma, LIST_GROUP)).resolves.toStrictEqual([
      { id: NO_LEAD_PRODUCT, name: "Alpha", archived: false, leadIds: [], updatedAt },
      {
        id: SOLO_LEAD_PRODUCT,
        name: "Beta",
        archived: false,
        leadId: LEAD_A,
        leadName: "Lead A",
        updatedAt,
      },
      {
        id: DUO_LEAD_PRODUCT,
        name: "Gamma",
        archived: false,
        leadIds: [LEAD_A, LEAD_B],
        updatedAt,
      },
    ]);

    // Real read shape of the query: full project row plus lead edges.
    expect(findMany).toHaveBeenCalledWith({
      where: { groupId: LIST_GROUP },
      include: { leads: { include: { lead: true } } },
      orderBy: { name: "asc" },
    });
  });
});
