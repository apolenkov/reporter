// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";

import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { I18nProvider } from "../../../../../../i18n/provider";
import { LeadForm } from "../lead-form-unfinished-save/lead-form";
import { REPORT_ID, Wrapper } from "../tests/lead-status-overview.fixtures";

vi.mock("next/navigation", () => ({
  usePathname: () => `/reporter/report/${REPORT_ID}`,
  useRouter: () => ({ replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

describe("LeadForm Overview without assignments", () => {
  const cases = [
    [
      "en",
      "No products or activities are assigned to you",
      {
        hint: "Ask an administrator to assign you a product or activity. You can fill in the report after that.",
        history: "Report history",
      },
    ],
    [
      "ru",
      "Вам не назначены ни продукты, ни направления",
      {
        hint: "Попросите администратора назначить вам продукт или направление. После этого можно заполнить отчёт.",
        history: "История отчётов",
      },
    ],
  ] as const;

  it.each(cases)(
    "shows only the next step and the way to the history (%s)",
    async (locale, title, texts) => {
      render(
        <I18nProvider initialLocale={locale}>
          <Wrapper unassigned>
            <LeadForm reportId={REPORT_ID} mode="overview" />
          </Wrapper>
        </I18nProvider>,
      );

      expect(await screen.findByRole("heading", { level: 1, name: title })).toBeVisible();
      expect(screen.getByText(texts.hint)).toBeVisible();
      expect(screen.getByRole("link", { name: texts.history })).toHaveAttribute("href", "/reports");
      // No editor sections, no draft status, no Submit: the week holds nothing.
      expect(screen.queryByTestId("status-overview")).toBeNull();
      expect(screen.queryByTestId("overview-save-state")).toBeNull();
      expect(screen.queryByTestId("lead-completion-submit")).toBeNull();
    },
  );
});
