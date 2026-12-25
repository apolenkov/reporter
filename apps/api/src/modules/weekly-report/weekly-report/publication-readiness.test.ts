import { describe, expect, it, vi } from "vitest";

import type { PrismaService } from "../../../infrastructure/prisma/prisma.service.js";
import { countPublicationReadiness } from "./publication-readiness.js";

const REPORT_ID = "a1111111-1111-4111-8111-111111111111";

const LEAD_ID = "a3333333-3333-4333-8333-333333333333";

type Row = Readonly<{
  authorId: string;
  status: "draft" | "submitted";
  version: number;
  sectionReviews: readonly { verdict: string; judgedVersion: number }[];
  reopenRequests: readonly { id: string }[];
}>;

const section = (over: Partial<Row> = {}): Row => ({
  authorId: LEAD_ID,
  status: "submitted",
  version: 3,
  sectionReviews: [],
  reopenRequests: [],
  ...over,
});

async function readinessOf(rows: readonly Row[]) {
  const findMany = vi.fn().mockResolvedValue(rows);
  const db = { reportSection: { findMany } } as unknown as PrismaService;
  const readiness = await countPublicationReadiness(db, REPORT_ID, new Set([LEAD_ID]));
  return { readiness, findMany };
}

describe("countPublicationReadiness", () => {
  it("counts a submitted section approved in its current version", async () => {
    const { readiness } = await readinessOf([
      section({ sectionReviews: [{ verdict: "approved", judgedVersion: 3 }] }),
      section(),
    ]);

    expect(readiness).toEqual({ approved: 1, reopenRequests: 0 });
  });

  it.each([
    [
      "an approval of an older version",
      { sectionReviews: [{ verdict: "approved", judgedVersion: 2 }] },
    ],
    [
      "an approval beside a current request for changes",
      {
        sectionReviews: [
          { verdict: "approved", judgedVersion: 3 },
          { verdict: "changes_requested", judgedVersion: 3 },
        ],
      },
    ],
    [
      "an approval of a section that went back to draft",
      {
        status: "draft",
        sectionReviews: [{ verdict: "approved", judgedVersion: 3 }],
      },
    ],
    [
      "a section of an author who is no longer an expected lead",
      {
        authorId: "a4444444-4444-4444-8444-444444444444",
        sectionReviews: [{ verdict: "approved", judgedVersion: 3 }],
      },
    ],
    // Table-driven case: the callback arguments follow the case-tuple positions.
  ] satisfies [string, Partial<Row>][])("does not count %s", async (_case, over) => {
    const { readiness } = await readinessOf([section(over)]);

    expect(readiness.approved).toBe(0);
  });

  it("counts pending return requests of every section of the report", async () => {
    const { readiness, findMany } = await readinessOf([
      section({ reopenRequests: [{ id: "r1" }] }),
      section({ reopenRequests: [{ id: "r2" }] }),
    ]);

    expect(readiness.reopenRequests).toBe(2);
    expect(findMany).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        where: { reportId: REPORT_ID },
        select: expect.objectContaining({
          reopenRequests: { where: { status: "pending" }, select: { id: true } },
        }) as unknown,
      }),
    );
  });
});
