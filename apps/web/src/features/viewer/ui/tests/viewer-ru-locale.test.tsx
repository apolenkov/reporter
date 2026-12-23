// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { I18nProvider } from "../../../../i18n/provider";
import { deriveViewerAuthority, ViewerAuthorityLabel } from "../viewer-authority-label";
import { ViewerContextControls } from "../viewer-context-controls";

describe("Viewer Russian locale", () => {
  it("renders working-report authority label and context controls in Russian", () => {
    const authority = deriveViewerAuthority("open", "ru");

    render(
      <I18nProvider initialLocale="ru">
        <ViewerAuthorityLabel authority={authority} />
        <ViewerContextControls
          periods={[]}
          reportId="r1"
          urlBuilder={(id) => `/reports/${id}`}
          includeArchive={false}
          setIncludeArchive={vi.fn()}
          scope="product"
          setScope={vi.fn()}
          editHref="/reports/r1"
          slidesHref="/reports/r1?mode=slides"
          mode="form"
          historyError
          historyLoading={false}
          historyTruncated
        />
      </I18nProvider>,
    );

    expect(screen.getByText("Рабочий отчёт (включает черновики)")).toBeInTheDocument();
    expect(screen.getByText("Черновик")).toBeInTheDocument();
    expect(screen.getByText("История периодов недоступна")).toBeInTheDocument();
    expect(screen.getByText(/Показаны последние \d+ периодов\./)).toBeInTheDocument();
    const scope = screen.getByLabelText("Группировка записей");
    expect(scope).toBeInTheDocument();
    // The spacer pushes the switches right only where the toolbar is one row.
    expect(scope.parentElement?.querySelector(".grow")).toHaveClass("max-md:hidden");
  });
});
