import { randomUUID } from "node:crypto";

import { compareReportRecords } from "@weeklyreport/shared";
import { expect, it } from "vitest";

import { cloneCarriedItem, cloneUnresolvedDecision } from "../carry-over-clones";

it("preserves mixed item and decision identities across a week boundary", () => {
  const order = [
    "00000000-0000-4000-8000-000000000001",
    "ffffffff-ffff-4fff-bfff-ffffffffffff",
    "01900000-0000-7000-8000-000000000001",
    "01900000-0000-7001-8000-000000000002",
  ];
  const context = {
    sourceReportId: randomUUID(),
    targetReportId: randomUUID(),
    carriedAt: new Date(),
  };
  const projectId = randomUUID();
  const carried = order.map((stableId) => {
    const source = { id: randomUUID(), stableId, text: stableId, stageNames: ["Development"] };
    const { item } = cloneCarriedItem(
      {
        ...source,
        projectId,
        type: "next",
        workflowStatus: "planned",
        tag: "feature",
        carriedOver: false,
      },
      context,
    );
    const { decision } = cloneUnresolvedDecision(
      {
        ...source,
        productId: projectId,
        deadline: null,
        resolvedAt: null,
        owner: "Lead",
        impact: "Impact",
      },
      context,
    );
    return { item, decision };
  });
  expect(carried.map((row) => row.item.stableId)).toEqual(order);
  expect(carried.map((row) => row.decision.stableId)).toEqual(order);
  for (const kind of ["item", "decision"] as const) {
    const rows = carried.toReversed().map((row) => row[kind]);
    expect(rows.toSorted(compareReportRecords).map((row) => row.stableId)).toEqual(order);
  }
});
