import type { ReportSectionReadModel } from "@weeklyreport/shared";
import { describe, expect, it } from "vitest";

import {
  makeReportSectionFixture,
  type ReportSectionFixture,
} from "../../../../test-utils/report-section-fixtures";
import type { CrossAuthorContentRow } from "../../../report-sections";
import {
  buildAuthorRoster,
  buildContributorRoster,
} from "../slide-grid-authors/slide-grid-authors";

const section = (over: ReportSectionFixture = {}): ReportSectionReadModel =>
  makeReportSectionFixture({
    reportSectionId: "sec-1",
    reportId: "rep-1",
    authorId: "lead-1",
    authorName: "Ильин В.П.",
    ...over,
  });

const foreignRow = (
  authorId: string,
  authorName: string,
  authorRole: CrossAuthorContentRow["authorRole"],
): CrossAuthorContentRow => ({
  authorId,
  authorName,
  authorRole,
  items: [],
  risks: [],
  decisions: [],
});

describe("buildAuthorRoster — color assignment", () => {
  it("derives initials, preserves identity fields, and sorts foreign authors by name", () => {
    const roster = buildAuthorRoster(section(), [
      foreignRow("co-z", "Zoe Zebra", "viewer"),
      foreignRow("co-a", "Alice Adams", "lead"),
    ]);

    expect(roster.owner).toMatchObject({
      id: "lead-1",
      name: "Ильин В.П.",
      role: "lead",
      initials: "ИВ",
      isOwner: true,
    });
    expect(roster.authors.slice(1)).toEqual([
      expect.objectContaining({
        id: "co-a",
        name: "Alice Adams",
        role: "lead",
        initials: "AA",
      }),
      expect.objectContaining({
        id: "co-z",
        name: "Zoe Zebra",
        role: "viewer",
        initials: "ZZ",
      }),
    ]);
  });

  it("cycles foreign authors through slots 1..5, owner keeps slot 0", () => {
    const roster = buildAuthorRoster(
      section(),
      ["a", "b", "c", "d", "e"].map((letter, index) =>
        foreignRow(`co-${String(index)}`, `${letter} ${letter}`, "lead"),
      ),
    );
    expect(roster.authors.map((a) => a.colorIndex)).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it("never assigns a foreign author the owner's slot 0, even past a 6-author cycle", () => {
    const roster = buildAuthorRoster(
      section(),
      Array.from({ length: 8 }, (_unused, index) =>
        foreignRow(`co-${String(index)}`, `Author ${String(index)}`, "lead"),
      ),
    );
    const foreignColorIndexes = roster.authors.filter((a) => !a.isOwner).map((a) => a.colorIndex);
    expect(foreignColorIndexes).toEqual([1, 2, 3, 4, 5, 1, 2, 3]);
    expect(foreignColorIndexes).not.toContain(0);
  });
});

describe("slide author canonical identity marks", () => {
  it.each([
    { name: "Ильин В.П.", expected: "ИВ" },
    { name: "Ильин", expected: "ИЛ" },
    { name: " ".repeat(3), expected: "??" },
    { name: "𠮷田 花子", expected: "𠮷花" },
    { name: "𠮷田", expected: "𠮷田" },
  ])("preserves $name initials in owner, foreign and contributor rosters", ({ name, expected }) => {
    const ownerSection = section({ authorName: name });
    const roster = buildAuthorRoster(ownerSection, [foreignRow("foreign", name, "lead")]);
    expect(roster.authors.map(({ initials }) => initials)).toEqual([expected, expected]);
    expect(buildContributorRoster([ownerSection])[0]).toMatchObject({
      initials: expected,
      colorIndex: 0,
      isOwner: false,
    });
    expect(
      roster.authors.map(({ colorIndex, isOwner }) => ({
        colorIndex,
        isOwner,
      })),
    ).toEqual([
      { colorIndex: 0, isOwner: true },
      { colorIndex: 1, isOwner: false },
    ]);
  });
});
