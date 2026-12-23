import { randomUUID } from "node:crypto";

import { describe, expect, it } from "vitest";

import { currentPeriodLifecycleSchema } from "./period-lifecycle.schema.js";

const PUBLISHED_AT = new Date("2026-07-24T18:00:00.000Z");
const REOPENED_AT = new Date("2026-07-25T09:00:00.000Z");

const baseLifecycle = {
  status: "draft" as const,
  periodState: "open" as const,
  periodStatus: "open" as const,
  archived: false,
  autoPublished: false,
  autoArchived: false,
  publishedAt: null,
  publishedById: null,
  reopenedAt: null,
};

interface LifecycleTuple {
  readonly periodState: string;
  readonly status: string;
  readonly archived: boolean;
  readonly periodStatus: string;
}

const validCoreTuples: readonly LifecycleTuple[] = [
  { periodState: "scheduled", status: "draft", archived: false, periodStatus: "open" },
  { periodState: "open", status: "draft", archived: false, periodStatus: "open" },
  { periodState: "open", status: "published", archived: false, periodStatus: "reopened" },
  { periodState: "published", status: "published", archived: false, periodStatus: "published" },
  { periodState: "archived", status: "draft", archived: true, periodStatus: "open" },
  { periodState: "archived", status: "published", archived: true, periodStatus: "published" },
];

const allCoreTuples = ["scheduled", "open", "published", "archived"].flatMap((periodState) =>
  ["draft", "published"].flatMap((status) =>
    [false, true].flatMap((archived) =>
      ["open", "published", "reopened"].map((periodStatus) => ({
        periodState,
        status,
        archived,
        periodStatus,
      })),
    ),
  ),
);

function tupleKey({ periodState, status, archived, periodStatus }: LifecycleTuple): string {
  return [periodState, status, archived, periodStatus].map(String).join("|");
}

const validTupleKeys = new Set(validCoreTuples.map(tupleKey));

const contradictoryCoreTuples = allCoreTuples.filter(
  (tuple) => !validTupleKeys.has(tupleKey(tuple)),
);

function lifecycleForTuple({ periodState, status, archived, periodStatus }: LifecycleTuple) {
  const published = status === "published";
  const reopened = periodStatus === "reopened";
  return {
    ...baseLifecycle,
    periodState,
    status,
    archived,
    periodStatus,
    publishedAt: published ? PUBLISHED_AT : null,
    publishedById: published ? randomUUID() : null,
    reopenedAt: reopened ? REOPENED_AT : null,
  };
}

describe("currentPeriodLifecycleSchema", () => {
  it("covers all 42 contradictory core combinations", () => {
    expect(contradictoryCoreTuples).toHaveLength(42);
  });

  it.each(validCoreTuples)(
    "accepts $periodState/$status/archived=$archived/$periodStatus",
    (tuple) => {
      expect(currentPeriodLifecycleSchema.safeParse(lifecycleForTuple(tuple)).success).toBe(true);
    },
  );

  it.each(contradictoryCoreTuples)(
    "rejects contradictory lifecycle combination $periodState/$status/archived=$archived/$periodStatus",
    (tuple) => {
      expect(currentPeriodLifecycleSchema.safeParse(lifecycleForTuple(tuple)).success).toBe(false);
    },
  );

  it.each(Object.keys(baseLifecycle))("rejects omitted %s", (field) => {
    const input = Object.fromEntries(
      Object.entries(baseLifecycle).filter(([key]) => key !== field),
    );
    expect(currentPeriodLifecycleSchema.safeParse(input).success).toBe(false);
  });

  it.each([
    ["publishedAt", PUBLISHED_AT],
    ["publishedById", randomUUID()],
    ["reopenedAt", REOPENED_AT],
    ["autoPublished", true],
    ["autoArchived", true],
  ] as const)("rejects draft periods carrying %s", (field, value) => {
    expect(
      currentPeriodLifecycleSchema.safeParse({
        ...baseLifecycle,
        [field]: value,
      }).success,
    ).toBe(false);
  });

  it("rejects autoArchived on a nonarchived publication at the audit flag", () => {
    const result = currentPeriodLifecycleSchema.safeParse({
      ...lifecycleForTuple({
        periodState: "published",
        status: "published",
        archived: false,
        periodStatus: "published",
      }),
      autoArchived: true,
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues).toEqual([expect.objectContaining({ path: ["autoArchived"] })]);
  });

  it("retains an autoarchived publication and rejects autoarchived drafts", () => {
    expect(
      currentPeriodLifecycleSchema.safeParse({
        ...lifecycleForTuple({
          periodState: "archived",
          status: "published",
          archived: true,
          periodStatus: "published",
        }),
        autoArchived: true,
      }).success,
    ).toBe(true);
    expect(
      currentPeriodLifecycleSchema.safeParse({
        ...lifecycleForTuple({
          periodState: "archived",
          status: "draft",
          archived: true,
          periodStatus: "open",
        }),
        autoArchived: true,
      }).success,
    ).toBe(false);
  });

  it("requires reopenedAt for the reopened lifecycle combination", () => {
    expect(
      currentPeriodLifecycleSchema.safeParse({
        ...lifecycleForTuple({
          periodState: "open",
          status: "published",
          archived: false,
          periodStatus: "reopened",
        }),
        reopenedAt: null,
      }).success,
    ).toBe(false);
  });

  it("requires publishedAt for every published lifecycle", () => {
    expect(
      currentPeriodLifecycleSchema.safeParse({
        ...lifecycleForTuple({
          periodState: "published",
          status: "published",
          archived: false,
          periodStatus: "published",
        }),
        publishedAt: null,
      }).success,
    ).toBe(false);
  });
});
