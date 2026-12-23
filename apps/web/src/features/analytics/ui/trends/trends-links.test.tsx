import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { PeriodReportLink, StatusReportLink } from "./trends-links";

const REPORT_ID = "10000000-0000-4000-8000-000000000001";

describe("PeriodReportLink", () => {
  it("links a period date to its report", () => {
    render(
      <PeriodReportLink periodStart="2026-08-17" periodEnd="2026-08-23" reportId={REPORT_ID} />,
    );

    expect(screen.getByRole("link", { name: "Aug 17–23, 2026" })).toHaveAttribute(
      "href",
      `/reports/${REPORT_ID}`,
    );
  });

  it("renders plain text when no report id is available", () => {
    render(<PeriodReportLink periodStart="2026-08-17" periodEnd="2026-08-23" reportId="" />);

    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(screen.getByText("Aug 17–23, 2026")).toBeVisible();
  });
});

describe("StatusReportLink", () => {
  it("links the status badge with a descriptive accessible name", () => {
    render(
      <StatusReportLink
        projectName="Alpha"
        periodStart="2026-08-17"
        periodEnd="2026-08-23"
        reportId={REPORT_ID}
        status="at-risk"
      />,
    );

    const link = screen.getByRole("link", {
      name: "At risk: Alpha, Aug 17–23, 2026, Open",
    });
    expect(link).toHaveAttribute("href", `/reports/${REPORT_ID}`);
    expect(link).toHaveTextContent("At risk");
  });

  it("keeps the badge without a link when no report id is available", () => {
    render(
      <StatusReportLink
        projectName="Alpha"
        periodStart="2026-08-17"
        periodEnd="2026-08-23"
        reportId=""
        status="at-risk"
      />,
    );

    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(screen.getByText("At risk")).toBeVisible();
  });
});
