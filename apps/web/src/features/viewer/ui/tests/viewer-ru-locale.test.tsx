// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { I18nProvider } from "../../../../i18n/provider";
import type { ReportPageControls } from "../../../report-pages";
import { SlidesViewTabs } from "../../../report-pages/ui/head/slides-view-tabs";
import { ReportPageHeader } from "../../../report-pages/ui/report-page/report-page-header";

const CONTROLS: ReportPageControls = {
  audience: "viewer",
  view: "slides",
  periods: [],
  urlBuilder: (id) => `/reports/${id}`,
  includeArchive: false,
  setIncludeArchive: vi.fn(),
  historyError: true,
  historyLoading: false,
  historyTruncated: true,
  scope: "product",
  setScope: vi.fn(),
  slidesHref: "/reports/r1?mode=slides",
  reportHref: "/reports/r1",
};

describe("Viewer Russian locale", () => {
  it("renders the slides header and its tabs in Russian", async () => {
    render(
      <I18nProvider initialLocale="ru">
        <ReportPageHeader
          periodStart={undefined}
          periodLabel="Сводный отчёт"
          controls={CONTROLS}
          status={{ periodStatus: "open", archived: false, submitted: 3, total: 10 }}
          hint={undefined}
          actions={null}
        />
        <SlidesViewTabs controls={CONTROLS} fullscreen={null} />
      </I18nProvider>,
    );

    expect(screen.getByTestId("report-page-status")).toHaveTextContent(
      "в работе, данные ещё изменятся",
    );
    expect(screen.getByRole("alert")).toHaveTextContent("История периодов недоступна");
    const scope = screen.getByRole("group", { name: "Группировка записей" });
    expect(within(scope).getByRole("button", { name: "По продуктам" })).toBeInTheDocument();
    expect(within(scope).getByRole("button", { name: "По лидам" })).toBeInTheDocument();
    const view = screen.getByRole("navigation", { name: "Вид отчёта" });
    expect(within(view).getByRole("link", { name: "Отчёт" })).not.toHaveAttribute("aria-current");
    expect(within(view).getByRole("link", { name: "Слайды" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await userEvent.click(screen.getByRole("button", { name: "Периоды и другие действия" }));
    expect(screen.getByRole("status")).toHaveTextContent(/Показаны последние \d+ периодов\./);
    // The slides offer no way to themselves from the header or its menu.
    expect(screen.getAllByRole("link", { name: "Слайды" })).toHaveLength(1);
  });
});
