import { describe, expect, it } from "vitest";
import type { z } from "zod";

import { leadItemCommentInputSchema } from "./lead-item-discussion.schema.js";
import {
  recordCommentViewSchema,
  REVIEW_COMMENT_MAX_LENGTH,
  reviewVerdictInputSchema,
  sectionReviewViewSchema,
} from "./review.schema.js";

const base = {
  reportSectionId: "6f1b0c5e-2f0a-4b53-9d43-0c2f4a1b7e11",
  version: 2,
};

describe("leadItemCommentInputSchema", () => {
  const itemId = "6f1b0c5e-2f0a-4b53-9d43-0c2f4a1b7e11";
  it("accepts only an item and safe comment text", () => {
    expect(leadItemCommentInputSchema.safeParse({ itemId, text: "Hello" }).success).toBe(true);
    for (const extra of [
      "authorId",
      "riskId",
      "decisionId",
      "reportId",
      "parentId",
      "groupId",
      "other",
    ]) {
      expect(
        leadItemCommentInputSchema.safeParse({
          itemId,
          text: "Hello",
          [extra]: itemId,
        }).success,
      ).toBe(false);
    }
    for (const text of ["", " ".repeat(3), "x".repeat(REVIEW_COMMENT_MAX_LENGTH + 1)]) {
      expect(leadItemCommentInputSchema.safeParse({ itemId, text }).success).toBe(false);
    }
    expect(leadItemCommentInputSchema.safeParse({ itemId: "invalid", text: "Hello" }).success).toBe(
      false,
    );
  });
});

describe("reviewVerdictInputSchema comment rule", () => {
  it("requires a visible comment for changes_requested", () => {
    for (const comment of [undefined, "", " ".repeat(3), "​"]) {
      expect(
        reviewVerdictInputSchema.safeParse({
          ...base,
          verdict: "changes_requested",
          comment,
        }).success,
      ).toBe(false);
    }
  });

  it("accepts a comment up to the limit and rejects longer text", () => {
    const ok = (comment: string) =>
      reviewVerdictInputSchema.safeParse({
        ...base,
        verdict: "changes_requested",
        comment,
      }).success;
    expect(ok("x".repeat(REVIEW_COMMENT_MAX_LENGTH))).toBe(true);
    expect(ok("x".repeat(REVIEW_COMMENT_MAX_LENGTH + 1))).toBe(false);
  });

  it("trims the comment before validating and returning it", () => {
    const parsed = reviewVerdictInputSchema.parse({
      ...base,
      verdict: "changes_requested",
      comment: "  Add a risk owner.  ",
    });
    expect(parsed.comment).toBe("Add a risk owner.");
  });

  it("accepts approved only without a comment", () => {
    expect(reviewVerdictInputSchema.safeParse({ ...base, verdict: "approved" }).success).toBe(true);
    expect(
      reviewVerdictInputSchema.safeParse({
        ...base,
        verdict: "approved",
        comment: "Looks good",
      }).success,
    ).toBe(false);
  });
});

describe("sectionReviewViewSchema", () => {
  it("carries the optional reviewer comment", () => {
    const view = {
      reviewerId: base.reportSectionId,
      verdict: "changes_requested",
      judgedVersion: 2,
      isCurrent: true,
      createdAt: new Date(),
    };
    expect(sectionReviewViewSchema.parse({ ...view, comment: "Fix X" }).comment).toBe("Fix X");
    expect(sectionReviewViewSchema.parse(view).comment).toBeUndefined();
  });
});

interface ReadFormatCase {
  readonly schema: z.ZodType;
  readonly view: Readonly<Record<string, unknown>>;
  readonly field: string;
}

describe.each([
  [
    "record comment text",
    {
      schema: recordCommentViewSchema,
      view: {
        id: "6f1b0c5e-2f0a-4b53-9d43-0c2f4a1b7e12",
        reviewerId: base.reportSectionId,
        createdAt: "2026-10-12T00:00:00.000Z",
      },
      field: "text",
    },
  ],
  [
    "verdict comment",
    {
      schema: sectionReviewViewSchema,
      view: {
        reviewerId: base.reportSectionId,
        verdict: "changes_requested",
        judgedVersion: 2,
        isCurrent: true,
        createdAt: "2026-10-12T00:00:00.000Z",
      },
      field: "comment",
    },
  ],
  // Table-driven case: the callback arguments follow the case-tuple positions.
] as const)("%s read format", (_label, { schema, view, field }: ReadFormatCase) => {
  // reads return stored comments as written; only the
  // composer and command inputs apply the comment write rule.
  it.each([
    ["the exact 2000-character boundary", "x".repeat(2000)],
    ["whitespace-only text", " ".repeat(3)],
    ["invisible-only text", "\u200B\u200C\u200D\uFEFF\u2060"],
    ["text above 2000 characters", "x".repeat(2001)],
    ["multiline text with surrounding spaces", "  Add a risk owner.\nNext line.  "],
    // Table-driven case: the callback arguments follow the case-tuple positions.
  ])("preserves %s without normalization", (_case, value) => {
    const result = schema.safeParse({ ...view, [field]: value });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).toMatchObject({ [field]: value });
    }
  });
});
