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
  it.each([
    [
      "en",
      "No products or activities are assigned to you",
      "Ask an administrator to assign you a product or activity. You can fill in the report after that.",
    ],
    [
      "ru",
      "Вам не назначены ни продукты, ни направления",
      "Попросите администратора назначить вам продукт или направление. После этого можно заполнить отчёт.",
    ],
  ] as const)("names the next step and offers no Submit (%s)", async (locale, title, hint) => {
    render(
      <I18nProvider initialLocale={locale}>
        <Wrapper unassigned>
          <LeadForm reportId={REPORT_ID} mode="overview" />
        </Wrapper>
      </I18nProvider>,
    );

    expect(await screen.findByText(title)).toBeVisible();
    expect(screen.getByText(hint)).toBeVisible();
    await screen.findByTestId("overview-save-state");
    expect(screen.queryByTestId("lead-completion-submit")).toBeNull();
  });
});
