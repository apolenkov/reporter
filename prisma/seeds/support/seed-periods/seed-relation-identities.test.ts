import type { PrismaClient } from "@prisma/client";
import { groupProductSchema } from "@weeklyreport/shared";
import { describe, expect, it, vi } from "vitest";

import { seedProducts as seedSimpleProducts } from "../../simple/seed-simple/seed-simple.products.js";
import { seedOrganizationBaseline } from "../seed-org.js";

// Viewer access has its own identity. Project ownership is now a foreign key.
type Row = Record<string, unknown>;

// Fake only the delegates seedOrganizationBaseline touches. For upserts the
// create payload is what a fresh run inserts, so that is where an explicit id
// must appear.
function fakeOrgPrisma(): {
  prisma: PrismaClient;
  viewerAccessCreates: Row[];
  projectCreates: Row[];
} {
  const viewerAccessCreates: Row[] = [];
  const projectCreates: Row[] = [];
  const noop = vi.fn(() => Promise.resolve({}));
  const prisma = {
    reportingGroup: { upsert: noop, update: noop },
    user: { upsert: noop },
    viewerGroupAccess: {
      upsert: vi.fn((args: { create: Row }) => {
        viewerAccessCreates.push(args.create);
        return Promise.resolve({});
      }),
    },
    projectLead: { upsert: noop },
    project: {
      upsert: vi.fn((args: { create: Row }) => {
        projectCreates.push(args.create);
        return Promise.resolve({});
      }),
    },
    stage: { upsert: noop },
  } as unknown as PrismaClient;
  return { prisma, viewerAccessCreates, projectCreates };
}

function fakeSimpleProductsPrisma(): {
  prisma: PrismaClient;
  projectRows: Row[];
} {
  const projectRows: Row[] = [];
  const prisma = {
    projectLead: { createMany: vi.fn(() => Promise.resolve({ count: 0 })) },
    project: {
      createMany: vi.fn((args: { data: Row[] }) => {
        projectRows.push(...args.data);
        return Promise.resolve({ count: args.data.length });
      }),
    },
  } as unknown as PrismaClient;
  return { prisma, projectRows };
}

// Every created relation row needs an explicit valid UUID (undefined must not
// pass), unique within its table and identical across equivalent fresh runs.
function expectDeterministicRelationIds(rows: readonly Row[], freshRunRows: readonly Row[]): void {
  expect(rows.length).toBeGreaterThan(0);
  expect(freshRunRows).toHaveLength(rows.length);
  const ids = rows.map((row) => row.id);
  for (const id of ids) {
    expect(groupProductSchema.unwrap().shape.id.safeParse(id).success).toBe(true);
  }
  expect(new Set(ids).size).toBe(ids.length);
  expect(ids).toEqual(freshRunRows.map((row) => row.id));
}

describe("seed relation identities", () => {
  it("seedOrganizationBaseline assigns deterministic UUIDs to ViewerGroupAccess rows", async () => {
    const first = fakeOrgPrisma();
    await seedOrganizationBaseline(first.prisma);
    const second = fakeOrgPrisma();
    await seedOrganizationBaseline(second.prisma);

    expectDeterministicRelationIds(first.viewerAccessCreates, second.viewerAccessCreates);
  });

  it("seedOrganizationBaseline assigns deterministic UUIDs to grouped projects", async () => {
    const first = fakeOrgPrisma();
    await seedOrganizationBaseline(first.prisma);
    const second = fakeOrgPrisma();
    await seedOrganizationBaseline(second.prisma);

    expectDeterministicRelationIds(first.projectCreates, second.projectCreates);
  });

  it("simple seedProducts assigns deterministic UUIDs to grouped projects", async () => {
    const first = fakeSimpleProductsPrisma();
    await seedSimpleProducts(first.prisma);
    const second = fakeSimpleProductsPrisma();
    await seedSimpleProducts(second.prisma);

    expectDeterministicRelationIds(first.projectRows, second.projectRows);
  });

  it("assigns one consistent group per project across simple and canonical seeds", async () => {
    const canonical = fakeOrgPrisma();
    await seedOrganizationBaseline(canonical.prisma);
    const simple = fakeSimpleProductsPrisma();
    await seedSimpleProducts(simple.prisma);
    const groups = new Map<unknown, unknown>();
    for (const { id, groupId } of [...canonical.projectCreates, ...simple.projectRows]) {
      expect(groupProductSchema.unwrap().shape.groupId.safeParse(groupId).success).toBe(true);
      if (groups.has(id)) expect(groups.get(id)).toBe(groupId);
      groups.set(id, groupId);
    }
  });
});
