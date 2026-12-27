import { expect, it } from "vitest";

import type { SectionReviewRow } from "../report-sections.include.js";
import { toReviewViews } from "./report-sections.record-views.js";

const updatedAt = new Date("2026-01-01T10:00:00Z");
const review: SectionReviewRow = {
  id: "review",
  reportSectionId: "section",
  reviewerId: "first",
  reviewer: { name: "First" },
  judgedVersion: 3,
  verdict: "changes_requested",
  comment: "Add scope",
  createdAt: updatedAt,
  updatedAt,
};
const draft = { status: "draft", version: 5, revokedAt: updatedAt } as const;
const later = new Date(updatedAt.getTime() + 10_001);

it.each([
  ["initial return", { ...draft, version: 3, revokedAt: null }, true],
  ["saved corrections", draft, true],
  [
    "same transaction at the tolerance boundary",
    { ...draft, revokedAt: new Date(updatedAt.getTime() + 10_000) },
    true,
  ],
  ["resubmission", { ...draft, status: "submitted" }, false],
  ["a later revocation without a verdict", { ...draft, revokedAt: later }, false],
  ["an accepted reopen request", { ...draft, version: 6, revokedAt: later }, false],
] as const)("reports pending changes for %s", (_, section, pending) => {
  expect(toReviewViews([review], section)[0]?.isReturnPending).toBe(pending);
});

it("uses the updated verdict on a reopened draft even when created earlier", () => {
  const revised = { ...review, judgedVersion: 5, updatedAt: later };
  expect(toReviewViews([revised], { ...draft, revokedAt: later })[0]?.isReturnPending).toBe(true);
});

it("keeps two returns on one version until a newer verdict supersedes them", () => {
  const other = { ...review, reviewerId: "second" };
  expect(toReviewViews([review, other], draft).map((view) => view.isReturnPending)).toEqual([
    true,
    true,
  ]);
  const approval = { ...other, judgedVersion: 4, verdict: "approved" } as const;
  expect(toReviewViews([review, approval], draft).map((view) => view.isReturnPending)).toEqual([
    false,
    false,
  ]);
});

it("does not revive a corrected return when a published week reopens", () => {
  const pending = (section: Parameters<typeof toReviewViews>[1]) =>
    toReviewViews([review], section)[0]?.isReturnPending;
  expect(pending(draft)).toBe(true);
  const submitted = { ...draft, status: "submitted" } as const;
  expect(pending(submitted)).toBe(false);
  const reopened = { ...submitted, status: "draft", revokedAt: later } as const;
  expect(pending(reopened)).toBe(false);
  // A draft never submitted for publication keeps its original return.
  expect(pending(draft)).toBe(true);
});
