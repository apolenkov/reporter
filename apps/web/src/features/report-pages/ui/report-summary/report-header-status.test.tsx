// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";

import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { I18nProvider } from "../../../../i18n/provider";
import { ReportHeaderStatus } from "./report-header-status";

function renderStatus(
  props: Partial<React.ComponentProps<typeof ReportHeaderStatus>> = {},
  locale: "en" | "ru" = "en",
) {
  return render(
    <I18nProvider initialLocale={locale}>
      <ReportHeaderStatus
        periodStatus="open"
        archived={false}
        submitted={5}
        total={10}
        {...props}
      />
    </I18nProvider>,
  );
}

describe("ReportHeaderStatus", () => {
  it("states a live readiness phrase once", () => {
    const { container } = renderStatus();

    expect(container).toHaveTextContent(
      "Live · 5 of 10 reporters submitted. Data may still change",
    );
    expect(container).not.toHaveTextContent("Draft");
    expect(container).not.toHaveTextContent("Working report");
  });

  it("adds approved and reopen-request totals for the head", () => {
    const { container } = renderStatus({
      publicationReadiness: { approved: 3, reopenRequests: 1 },
    });

    expect(container).toHaveTextContent(
      "Live · 5 of 10 reporters submitted · approved 3 sections · reopen requests 1. Data may still change",
    );
  });

  it("shows the publication date and publisher for a published report", () => {
    const { container } = renderStatus({
      periodStatus: "published",
      publication: {
        publishedAt: new Date("2026-12-20T09:00:00.000Z"),
        timeZone: "UTC",
        publishedByName: "Ivanov Ivan Petrovich",
      },
    });

    expect(container).toHaveTextContent(
      "Published Dec 20, Ivanov I.P. · 5 of 10 reporters submitted",
    );
  });

  it("names the publication day on the organization clock", () => {
    const { container } = renderStatus({
      periodStatus: "published",
      publication: {
        publishedAt: new Date("2026-12-20T22:59:00.000Z"),
        timeZone: "Europe/Moscow",
      },
    });

    expect(container).toHaveTextContent("Published Dec 21 ·");
  });

  it("shows only the publication date when the publisher name is absent", () => {
    const { container } = renderStatus({
      periodStatus: "published",
      publication: { publishedAt: new Date("2026-12-20T09:00:00.000Z"), timeZone: "UTC" },
    });

    expect(container).toHaveTextContent("Published Dec 20 · 5 of 10 reporters submitted");
  });

  it("keeps the archived lifecycle and ratio", () => {
    const { container } = renderStatus({
      periodStatus: "published",
      archived: true,
      submitted: 4,
      total: 6,
    });

    expect(container).toHaveTextContent("Archived · 4 of 6 reporters submitted");
  });

  it("tells the publication apart from the archive", () => {
    const { container } = renderStatus({
      periodStatus: "published",
      archived: true,
      publication: {
        publishedAt: new Date("2026-12-20T09:00:00.000Z"),
        timeZone: "UTC",
        publishedByName: "Ivanov Ivan Petrovich",
      },
    });

    expect(container).toHaveTextContent(
      "Archived · Published Dec 20, Ivanov I.P. · 5 of 10 reporters submitted",
    );
  });

  it("names a reopened period in the same phrase and keeps only the counts unbroken", () => {
    const { container } = renderStatus({ periodStatus: "reopened", liveLabel: "Reopened" });

    expect(container).toHaveTextContent(
      "Reopened · 5 of 10 reporters submitted. Data may still change",
    );
    expect(screen.getByText("5 of 10 reporters submitted")).toHaveClass("whitespace-nowrap");
    expect(screen.getByText("Reopened")).not.toHaveClass("whitespace-nowrap");
  });

  it("speaks Russian for a live report", () => {
    const { container } = renderStatus({}, "ru");

    expect(container).toHaveTextContent("В работе · отправили 5 из 10 лидов. Данные ещё изменятся");
  });
});
