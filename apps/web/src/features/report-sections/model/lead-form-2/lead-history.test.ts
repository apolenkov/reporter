import type { CompiledHistoryEntry, MyHistoryEntry } from "@weeklyreport/shared";
import { describe, expect, it } from "vitest";

import {
  formatPeriodRangeWithYear,
  formatRelativePast,
  isoWeekNumber,
} from "../../../../shared/lib/format/format-date";
import { mapCompiledHistoryEntries, mapHistoryEntries } from "./lead-history";

const baseEntry = (overrides: Partial<MyHistoryEntry> = {}): MyHistoryEntry => ({
  sectionId: "11111111-1111-4111-8111-111111111111",
  reportId: "22222222-2222-4222-8222-222222222222",
  periodStart: new Date("2026-04-14T00:00:00.000Z"),
  periodEnd: new Date("2026-04-20T00:00:00.000Z"),
  deadline: null,
  reportStatus: "draft",
  sectionStatus: "draft",
  submittedAt: null,
  publishedAt: null,
  ...overrides,
});

describe("formatPeriodRangeWithYear", () => {
  it("formats a same-month range as 'Apr 14–20, 2026'", () => {
    expect(
      formatPeriodRangeWithYear(
        new Date("2026-04-14T00:00:00.000Z"),
        new Date("2026-04-20T00:00:00.000Z"),
      ),
    ).toBe("Apr 14–20, 2026");
  });

  it("formats a cross-month range as 'Apr 28–May 4, 2026'", () => {
    expect(
      formatPeriodRangeWithYear(
        new Date("2026-04-28T00:00:00.000Z"),
        new Date("2026-05-04T00:00:00.000Z"),
      ),
    ).toBe("Apr 28–May 4, 2026");
  });
});

describe("formatRelativePast long variant", () => {
  const now = new Date("2026-04-20T12:00:00.000Z");

  it("returns 'just now' for a submission less than a minute old", () => {
    const submitted = new Date(now.getTime() - 30 * 1000);
    expect(formatRelativePast(submitted, { now, timeZone: "UTC", variant: "long" })).toBe(
      "just now",
    );
  });

  it("returns 'N min ago' for a submission 2 minutes old", () => {
    const submitted = new Date(now.getTime() - 2 * 60 * 1000);
    expect(formatRelativePast(submitted, { now, timeZone: "UTC", variant: "long" })).toBe(
      "2 min ago",
    );
  });

  it("returns '1 hour ago' for a submission exactly 1 hour old (singular)", () => {
    const submitted = new Date(now.getTime() - 60 * 60 * 1000);
    expect(formatRelativePast(submitted, { now, timeZone: "UTC", variant: "long" })).toBe(
      "1 hour ago",
    );
  });

  it("returns 'N hours ago' for a submission 5 hours old (plural)", () => {
    const submitted = new Date(now.getTime() - 5 * 60 * 60 * 1000);
    expect(formatRelativePast(submitted, { now, timeZone: "UTC", variant: "long" })).toBe(
      "5 hours ago",
    );
  });

  it("formats a multi-day-old submission as a short 'Apr 18' style", () => {
    const submitted = new Date("2026-04-18T15:30:00.000Z");
    expect(formatRelativePast(submitted, { now, timeZone: "UTC", variant: "long" })).toBe("Apr 18");
  });
});

describe("isoWeekNumber", () => {
  it("returns 16 for 2026-04-14 (a Tuesday in ISO week 16)", () => {
    expect(isoWeekNumber(new Date("2026-04-14T00:00:00.000Z"))).toBe(16);
  });

  it("returns 2 for 2026-01-05 (Monday of ISO week 2 of 2026)", () => {
    expect(isoWeekNumber(new Date("2026-01-05T00:00:00.000Z"))).toBe(2);
  });
});

describe("mapHistoryEntries", () => {
  const now = new Date("2026-04-20T12:00:00.000Z");

  it("returns an empty array for an empty input", () => {
    expect(mapHistoryEntries([], now)).toEqual([]);
  });

  it("forecasts only a personal draft and preserves existing risk counts", () => {
    const trafficLights = { green: 1, yellow: 2, red: 1, empty: 3 };
    const draft = baseEntry({ trafficLights, markedWithoutRiskCount: 1 });
    const submitted = baseEntry({ trafficLights, sectionStatus: "submitted", submittedAt: now });
    const published = baseEntry({ trafficLights, reportStatus: "published" });
    const archived = baseEntry({ trafficLights, archived: true });
    const [current, ...past] = mapHistoryEntries([draft, submitted, published, archived], now);
    expect(current?.trafficLights).toEqual({ green: 4, yellow: 2, red: 1, empty: 0 });
    expect(current?.markedWithoutRiskCount).toBe(0);
    expect(trafficLights.empty).toBe(3);
    for (const entry of past) expect(entry.trafficLights).toEqual(trafficLights);
  });

  it("maps a draft entry: status='draft' and submittedAt === null", () => {
    const result = mapHistoryEntries(
      [baseEntry({ sectionStatus: "draft", submittedAt: null })],
      now,
    );
    expect(result).toHaveLength(1);
    expect(result[0]?.status).toBe("draft");
    expect(result[0]?.submissionState).toBe("not-submitted");
    expect(result[0]?.submittedAt).toBeNull();
  });

  it("maps a submitted entry 2 min ago to submittedAt === '2 min ago'", () => {
    const submitted = new Date(now.getTime() - 2 * 60 * 1000);
    const result = mapHistoryEntries(
      [baseEntry({ sectionStatus: "submitted", submittedAt: submitted })],
      now,
    );
    expect(result[0]?.status).toBe("submitted");
    expect(result[0]?.submissionState).toBe("submitted");
    expect(result[0]?.submittedAt).toBe("2 min ago");
  });

  it("carries publishedAt for a submitted entry that was later published", () => {
    const published = new Date(now.getTime() - 60 * 1000);
    const result = mapHistoryEntries(
      [
        baseEntry({
          sectionStatus: "submitted",
          submittedAt: new Date(now.getTime() - 2 * 60 * 1000),
          publishedAt: published,
        }),
      ],
      now,
    );
    expect(result[0]?.publishedAt).toBe("1 min ago");
  });

  it("shows a draft section of a reopened period as Reopened, keeping the last publication", () => {
    const published = new Date(now.getTime() - 8 * 60 * 1000);
    const [entry] = mapHistoryEntries(
      [
        baseEntry({
          sectionStatus: "draft",
          reopened: true,
          publishedAt: published,
        }),
      ],
      now,
    );
    expect(entry?.status).toBe("reopened");
    expect(entry?.reopened).toBe(true);
    expect(entry?.publishedAt).toBe("8 min ago");
  });

  it("keeps Submitted for a section the lead resubmitted in a reopened period", () => {
    const [entry] = mapHistoryEntries(
      [
        baseEntry({
          sectionStatus: "submitted",
          submittedAt: new Date(now.getTime() - 60 * 1000),
          reopened: true,
        }),
      ],
      now,
    );
    expect(entry?.status).toBe("submitted");
    expect(entry?.reopened).toBe(true);
  });

  it("computes dateRange 'Apr 14–20, 2026' for a same-month period", () => {
    const result = mapHistoryEntries(
      [
        baseEntry({
          periodStart: new Date("2026-04-14T00:00:00.000Z"),
          periodEnd: new Date("2026-04-20T00:00:00.000Z"),
        }),
      ],
      now,
    );
    expect(result[0]?.dateRange).toBe("Apr 14–20, 2026");
  });

  it("computes dateRange 'Apr 28–May 4, 2026' for a cross-month period", () => {
    const result = mapHistoryEntries(
      [
        baseEntry({
          periodStart: new Date("2026-04-28T00:00:00.000Z"),
          periodEnd: new Date("2026-05-04T00:00:00.000Z"),
        }),
      ],
      now,
    );
    expect(result[0]?.dateRange).toBe("Apr 28–May 4, 2026");
  });

  it("computes weekLabel 'Week 16' from periodStart in ISO week 16", () => {
    const result = mapHistoryEntries(
      [baseEntry({ periodStart: new Date("2026-04-14T00:00:00.000Z") })],
      now,
    );
    expect(result[0]?.weekLabel).toBe("Week 16");
  });

  it("uses sectionId as id and reportId as periodId", () => {
    const result = mapHistoryEntries(
      [
        baseEntry({
          sectionId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          reportId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
        }),
      ],
      now,
    );
    expect(result[0]?.id).toBe("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
    expect(result[0]?.periodId).toBe("bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb");
  });

  it("defaults missing aggregate fields to zeros", () => {
    const result = mapHistoryEntries([baseEntry()], now);
    expect(result[0]?.itemCount).toBe(0);
    expect(result[0]?.riskCount).toBe(0);
    expect(result[0]?.decisionCount).toBe(0);
    expect(result[0]?.priorityCount).toBe(0);
    expect(result[0]?.archived).toBe(false);
    expect(result[0]?.createdAt).toBeNull();
    expect(result[0]?.lastEditAt).toBeNull();
    expect(result[0]?.trafficLights).toEqual({ green: 0, yellow: 0, red: 0, empty: 0 });
  });

  it("maps projected counts, traffic lights, and activity timestamps", () => {
    const result = mapHistoryEntries(
      [
        baseEntry({
          createdAt: new Date("2026-04-18T15:30:00.000Z"),
          updatedAt: new Date("2026-04-20T10:30:00.000Z"),
          lastEditAt: new Date("2026-04-20T11:00:00.000Z"),
          itemCount: 5,
          riskCount: 1,
          decisionCount: 2,
          priorityCount: 3,
          productCount: 3,
          archived: true,
          trafficLights: { green: 2, yellow: 0, red: 1, empty: 0 },
        }),
      ],
      now,
    );

    expect(result[0]).toMatchObject({
      itemCount: 5,
      riskCount: 1,
      decisionCount: 2,
      priorityCount: 3,
      productCount: 3,
      archived: true,
      createdAt: "Apr 18",
      lastEditAt: "1 hour ago",
      trafficLights: { green: 2, yellow: 0, red: 1, empty: 0 },
    });
  });
});

describe("mapCompiledHistoryEntries", () => {
  const now = new Date("2026-05-11T12:00:00.000Z");

  const compiledEntry = (overrides: Partial<CompiledHistoryEntry> = {}): CompiledHistoryEntry => ({
    reportId: "55555555-5555-4555-8555-555555555555",
    periodStart: new Date("2026-05-04T00:00:00.000Z"),
    periodEnd: new Date("2026-05-10T23:59:59.000Z"),
    publishedAt: new Date("2026-05-11T09:00:00.000Z"),
    archived: false,
    reopened: false,
    publishedByName: "Head User",
    trafficLights: { green: 2, yellow: 1, red: 0, empty: 0 },
    markedWithoutRiskCount: 0,
    itemCount: 3,
    riskCount: 1,
    decisionCount: 2,
    priorityCount: 1,
    sectionCount: 2,
    productCount: 2,
    ...overrides,
  });

  it("shows the publication day on the organization clock", () => {
    const entries = [compiledEntry({ publishedAt: new Date("2026-04-10T22:59:00.000Z") })];
    expect(mapCompiledHistoryEntries(entries, now, { locale: "en" })[0]?.publishedAt).toBe(
      "Apr 10",
    );
    expect(
      mapCompiledHistoryEntries(entries, now, { locale: "en", timeZone: "UTC" })[0]
        ?.publishedAtTitle,
    ).toMatch(/^Fri, Apr 10, (2026, )?10:59\sPM UTC$/u);
    expect(
      mapCompiledHistoryEntries(entries, now, { locale: "en", timeZone: "Europe/Moscow" })[0]
        ?.publishedAt,
    ).toBe("Apr 11");
    expect(
      mapCompiledHistoryEntries(entries, now, { locale: "en", timeZone: "Europe/Moscow" })[0]
        ?.publishedAtTitle,
    ).toMatch(/^Sat, Apr 11, (2026, )?1:59\sAM MSK$/u);
  });

  it("shows exact times on the organization clock wherever the page renders", () => {
    const entry = baseEntry({
      sectionStatus: "submitted",
      submittedAt: new Date("2026-05-15T09:00:00.000Z"),
    });
    expect(mapHistoryEntries([entry], now, { locale: "en" })[0]?.submittedAtTitle).toMatch(
      /9:00\sAM UTC$/u,
    );
    expect(
      mapHistoryEntries([entry], now, { locale: "en", timeZone: "Europe/Moscow" })[0]
        ?.submittedAtTitle,
    ).toMatch(/12:00\sPM MSK$/u);
  });

  it("names the year and the zone in the hint of an earlier year", () => {
    const entry = baseEntry({
      sectionStatus: "submitted",
      submittedAt: new Date("2025-12-30T21:30:00.000Z"),
      createdAt: new Date("2025-12-30T21:30:00.000Z"),
      lastEditAt: new Date("2025-12-30T21:30:00.000Z"),
      publishedAt: new Date("2025-12-30T21:30:00.000Z"),
    });
    const [mapped] = mapHistoryEntries([entry], now, { locale: "en", timeZone: "Europe/Moscow" });
    const expected = "Wed, Dec 31, 2025, 12:30 AM MSK";

    expect(mapped?.submittedAtTitle).toBe(expected);
    expect(mapped?.publishedAtTitle).toBe(expected);
    expect(mapped?.createdAtTitle).toBe(expected);
    expect(mapped?.lastEditAtTitle).toBe(expected);
  });

  it("maps compiled published reports to /reports/[reportId] history cards", () => {
    const result = mapCompiledHistoryEntries([compiledEntry()], now);

    expect(result[0]).toMatchObject({
      id: "55555555-5555-4555-8555-555555555555",
      periodId: "55555555-5555-4555-8555-555555555555",
      href: "/reports/55555555-5555-4555-8555-555555555555",
      weekLabel: "Week 19",
      dateRange: "May 4–10, 2026",
      status: "published",
      archived: false,
      submissionState: "unavailable",
      submittedAt: null,
      publishedAt: "3 hours ago",
      trafficLights: { green: 2, yellow: 1, red: 0, empty: 0 },
      itemCount: 3,
      riskCount: 1,
      decisionCount: 2,
      priorityCount: 1,
      productCount: 2,
    });
  });

  it("marks compiled archived reports as archived", () => {
    const result = mapCompiledHistoryEntries([compiledEntry({ archived: true })], now);

    expect(result[0]?.status).toBe("archived");
    expect(result[0]?.archived).toBe(true);
    expect(result[0]?.submissionState).toBe("unavailable");
  });

  it("marks a compiled report whose period was reopened as reopened", () => {
    const result = mapCompiledHistoryEntries([compiledEntry({ reopened: true })], now);

    expect(result[0]?.status).toBe("reopened");
    expect(result[0]?.reopened).toBe(true);
    expect(result[0]?.archived).toBe(false);
  });
});
