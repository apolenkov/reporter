import { describe, expect, it } from "vitest";

import {
  extractReportId,
  filterQuickJumpOptions,
  groupQuickJumpOptions,
  leadHref,
  productHref,
  reportHref,
  uniqueById,
} from "./quick-jump-model";

const options = [
  { id: "page:report", group: "pages" as const, label: "Report", href: "/reporter/report" },
  { id: "week:w1", group: "weeks" as const, label: "Week 42", detail: "Oct 12–18", href: "/x" },
  { id: "product:p1", group: "products" as const, label: "Atlas", href: "/x#p1" },
  { id: "lead:l1", group: "leads" as const, label: "Alex", detail: "Platform", href: "/x?l1" },
];

describe("quick jump model", () => {
  it("filters by label and detail case-insensitively", () => {
    expect(filterQuickJumpOptions(options, "  atlas ").map((option) => option.id)).toEqual([
      "product:p1",
    ]);
    expect(filterQuickJumpOptions(options, "platform").map((option) => option.id)).toEqual([
      "lead:l1",
    ]);
    expect(filterQuickJumpOptions(options, "")).toHaveLength(4);
    expect(filterQuickJumpOptions(options, "missing")).toEqual([]);
  });

  it("groups options in a stable order and omits empty groups", () => {
    expect(groupQuickJumpOptions(options).map((group) => group.group)).toEqual([
      "pages",
      "weeks",
      "products",
      "leads",
    ]);
    const weekFirst = options.filter(
      (option) => option.id === "week:w1" || option.id === "page:report",
    );
    expect(groupQuickJumpOptions(weekFirst).map((group) => group.group)).toEqual([
      "pages",
      "weeks",
    ]);
    expect(groupQuickJumpOptions(weekFirst).flatMap((group) => group.options)).toHaveLength(2);
  });

  it("builds role-specific existing report addresses", () => {
    expect(reportHref("lead", "r 1")).toBe("/reporter/report/r%201");
    expect(reportHref("viewer", "r1")).toBe("/reports/r1");
    expect(reportHref("head", "r1")).toBe("/head/report/r1");
    expect(reportHref("admin", "r1")).toBe("/head/report/r1");
    expect(leadHref("head", "r1", "u1")).toBe(
      "/head/report/r1?authorId=u1&scope=lead#report-lead-u1",
    );
    expect(leadHref("viewer", "r1", "u1")).toBe(
      "/reports/r1?authorId=u1&scope=lead#report-lead-u1",
    );
    expect(productHref("lead", "r1", "p1")).toBe("/reporter/report/r1#product:p1");
    expect(productHref("viewer", "r1", "p1")).toBe("/reports/r1#report-product-p1");
    expect(productHref("head", "r1", "p1")).toBe("/head/report/r1?scope=product#report-product-p1");
  });

  it("extracts the report id only from report screens", () => {
    expect(extractReportId("/reporter/report/r1")).toBe("r1");
    expect(extractReportId("/head/report/r2")).toBe("r2");
    expect(extractReportId("/reports/r3")).toBe("r3");
    expect(extractReportId("/reports/trends")).toBeNull();
    expect(extractReportId("/reports")).toBeNull();
    expect(extractReportId("/head/dashboard")).toBeNull();
  });

  it("drops duplicate options by id keeping the first", () => {
    expect(
      uniqueById([
        { id: "a", value: 1 },
        { id: "b", value: 2 },
        { id: "a", value: 3 },
      ]),
    ).toEqual([
      { id: "a", value: 1 },
      { id: "b", value: 2 },
    ]);
  });
});
