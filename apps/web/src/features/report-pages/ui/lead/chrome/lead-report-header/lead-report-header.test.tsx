// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { I18nProvider } from "../../../../../../i18n/provider";
import type { LeadFormLoadedViewModel } from "../../../../../report-sections";
import { formatLeadDeadlineCopy, LeadReportDeadlineLine } from "./lead-report-deadline";
import { deriveLeadReportLifecycle, LeadReportStatusLine } from "./lead-report-status-line";
import { LeadReportTitleBlock } from "./lead-report-title-block";

const MOSCOW = "Europe/Moscow";

function viewModel(overrides: Partial<LeadFormLoadedViewModel> = {}): LeadFormLoadedViewModel {
  return {
    isReadOnly: false,
    hasPendingReopen: false,
    reportStatus: "draft",
    reopened: false,
    publishedAt: null,
    submittedAt: null,
    reportDeadline: null,
    organizationTimeZone: "UTC",
    ...overrides,
  } as LeadFormLoadedViewModel;
}

describe("lead report deadline copy", () => {
  it("shows the organization-clock deadline and full days left", () => {
    expect(
      formatLeadDeadlineCopy({
        deadline: new Date("2026-12-25T15:00:00.000Z"),
        timeZone: MOSCOW,
        locale: "ru",
        now: new Date("2026-12-23T15:00:00.000Z"),
      }),
    ).toBe("Отправить до пт, 25 дек., 18:00 МСК · осталось 2\u00A0дня");
  });

  it("says the deadline has passed with its organization date", () => {
    expect(
      formatLeadDeadlineCopy({
        deadline: new Date("2026-12-25T15:00:00.000Z"),
        timeZone: MOSCOW,
        locale: "ru",
        now: new Date("2026-12-25T15:01:00.000Z"),
      }),
    ).toBe("Срок прошёл 25 дек.");
  });

  it("says less than a day left inside the last day", () => {
    expect(
      formatLeadDeadlineCopy({
        deadline: new Date("2026-12-25T15:00:00.000Z"),
        timeZone: MOSCOW,
        locale: "ru",
        now: new Date("2026-12-25T10:00:00.000Z"),
      }),
    ).toBe("Отправить до пт, 25 дек., 18:00 МСК · осталось меньше дня");
  });
});

describe("lead report status line", () => {
  it("prefers published over submitted unless the period is reopened", () => {
    const publishedAt = new Date("2026-12-20T10:00:00.000Z");
    const submittedAt = new Date("2026-12-18T10:00:00.000Z");
    const base = viewModel({ reportStatus: "published", publishedAt, submittedAt });

    expect(deriveLeadReportLifecycle(base, true)).toEqual({
      kind: "published",
      date: publishedAt,
    });
    expect(deriveLeadReportLifecycle({ ...base, reopened: true }, false)).toEqual({
      kind: "draft",
      date: null,
    });
    expect(deriveLeadReportLifecycle({ ...base, reopened: true }, true)).toEqual({
      kind: "submitted",
      date: submittedAt,
    });
  });

  it("shows one Russian submitted line with reopen and read-only suffixes", () => {
    const submittedAt = new Date("2026-12-21T12:00:00.000Z");
    render(
      <I18nProvider initialLocale="ru">
        <LeadReportStatusLine
          viewModel={viewModel({
            reportStatus: "draft",
            submittedAt,
            isReadOnly: true,
            hasPendingReopen: true,
          })}
          isSubmitted
        />
      </I18nProvider>,
    );

    expect(screen.getByTestId("lead-report-status-line")).toHaveTextContent(
      "Отправлен пн, 21 дек., 12:00 UTC · возврат запрошен · только чтение",
    );
    expect(screen.getByText("Этот отчёт доступен только для чтения.")).toBeInTheDocument();
  });

  it("shows a published line and a draft line", () => {
    const publishedAt = new Date("2026-12-20T12:00:00.000Z");
    const { rerender } = render(
      <I18nProvider initialLocale="ru">
        <LeadReportStatusLine
          viewModel={viewModel({ reportStatus: "published", publishedAt, isReadOnly: true })}
          isSubmitted
        />
      </I18nProvider>,
    );
    expect(screen.getByTestId("lead-report-status-line")).toHaveTextContent(
      "Опубликован 20 дек. · только чтение",
    );
    rerender(
      <I18nProvider initialLocale="ru">
        <LeadReportStatusLine viewModel={viewModel()} isSubmitted={false} />
      </I18nProvider>,
    );
    expect(screen.getByTestId("lead-report-status-line")).toHaveTextContent("Черновик");
  });

  it("shows the submission date on the organization's clock", () => {
    const submittedAt = new Date("2026-12-21T23:30:00.000Z");
    render(
      <I18nProvider initialLocale="ru">
        <LeadReportStatusLine
          viewModel={viewModel({
            reportStatus: "draft",
            submittedAt,
            organizationTimeZone: MOSCOW,
          })}
          isSubmitted
        />
      </I18nProvider>,
    );

    expect(screen.getByTestId("lead-report-status-line")).toHaveTextContent(
      "Отправлен вт, 22 дек., 02:30 МСК · только чтение",
    );
  });
});

describe("lead report title block deadline", () => {
  const deadline = new Date("2026-12-25T15:00:00.000Z");

  it.each([
    [
      "a draft",
      { model: viewModel({ reportDeadline: deadline }), isSubmitted: false, shown: true },
    ],
    [
      "a returned section",
      {
        model: viewModel({
          reportStatus: "published",
          publishedAt: new Date("2026-12-20T10:00:00.000Z"),
          reopened: true,
          reportDeadline: deadline,
        }),
        isSubmitted: false,
        shown: true,
      },
    ],
    [
      "a submitted report",
      {
        model: viewModel({
          submittedAt: new Date("2026-12-21T10:00:00.000Z"),
          reportDeadline: deadline,
        }),
        isSubmitted: true,
        shown: false,
      },
    ],
    [
      "a published report",
      {
        model: viewModel({
          reportStatus: "published",
          publishedAt: new Date("2026-12-20T10:00:00.000Z"),
          reportDeadline: deadline,
        }),
        isSubmitted: true,
        shown: false,
      },
    ],
    // Table-driven case: the callback arguments follow the case-tuple positions.
  ])("shows the deadline line only for %s", (_name, { model, isSubmitted, shown }) => {
    render(
      <I18nProvider initialLocale="en">
        <LeadReportTitleBlock
          periodLabel="Week 17"
          isReadOnly={isSubmitted}
          viewModel={model}
          isSubmitted={isSubmitted}
        />
      </I18nProvider>,
    );

    expect(screen.queryByTestId("lead-report-deadline") !== null).toBe(shown);
  });

  it("hides the deadline line when the loaded period has no deadline", () => {
    render(
      <I18nProvider initialLocale="en">
        <LeadReportTitleBlock
          periodLabel="Week 17"
          isReadOnly={false}
          viewModel={viewModel({ reportDeadline: null })}
          isSubmitted={false}
        />
      </I18nProvider>,
    );

    expect(screen.queryByTestId("lead-report-deadline")).toBeNull();
  });
});

describe("lead report deadline line", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("updates the copy after one minute and clears the clock on unmount", () => {
    vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
    vi.setSystemTime(new Date("2026-12-25T14:59:30.000Z"));
    const before = vi.getTimerCount();
    const { unmount } = render(
      <I18nProvider initialLocale="ru">
        <LeadReportDeadlineLine deadline={new Date("2026-12-25T15:00:00.000Z")} timeZone={MOSCOW} />
      </I18nProvider>,
    );
    expect(vi.getTimerCount()).toBe(before + 1);
    const line = screen.getByTestId("lead-report-deadline");
    expect(line).toHaveTextContent("осталось меньше дня");
    act(() => {
      vi.advanceTimersByTime(59_000);
    });
    expect(line).toHaveTextContent("осталось меньше дня");
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(line).toHaveTextContent("Срок прошёл 25 дек.");
    unmount();
    expect(vi.getTimerCount()).toBe(before);
  });

  it("renders the organization-clock deadline", () => {
    // The line reads the wall clock, so an unfixed run after the 2026-12-25
    // 18:00 MSK deadline showed the expired copy; pin "now" before the
    // deadline so the future-deadline copy holds regardless of the real date.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-23T15:00:00.000Z"));
    render(
      <I18nProvider initialLocale="ru">
        <LeadReportDeadlineLine deadline={new Date("2026-12-25T15:00:00.000Z")} timeZone={MOSCOW} />
      </I18nProvider>,
    );
    expect(screen.getByTestId("lead-report-deadline")).toHaveTextContent(
      "Отправить до пт, 25 дек., 18:00 МСК · осталось 2 дня",
    );
  });
});
