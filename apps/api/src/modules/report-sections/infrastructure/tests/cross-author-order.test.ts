import { expect, it, vi } from "vitest";

import type { PrismaService } from "../../../../infrastructure/prisma/prisma.service";
import { fetchForeignContentSections } from "../item-outcome/lead-form-cross-author.fetch";

it("orders mixed co-author collections without exposing their durable keys", async () => {
  const expected = [
    "00000000-0000-4000-8000-000000000001",
    "ffffffff-ffff-4fff-bfff-ffffffffffff",
    "01900000-0000-7000-8000-000000000001",
    "01900000-0000-7001-8000-000000000002",
  ];
  const records = expected.toSorted().map((stableId) => ({ id: stableId, stableId }));
  const findMany = vi.fn(() =>
    Promise.resolve([{ items: records, risks: records, decisions: records }]),
  );
  const prisma = {
    reportSection: { findMany },
  } as unknown as PrismaService;

  const [section] = await fetchForeignContentSections(prisma, "report-id", ["author-id"]);
  for (const rows of [section?.items, section?.risks, section?.decisions]) {
    expect(rows?.map((row) => row.id)).toEqual(expected);
    expect(rows?.[0]).not.toHaveProperty("stableId");
  }
});
