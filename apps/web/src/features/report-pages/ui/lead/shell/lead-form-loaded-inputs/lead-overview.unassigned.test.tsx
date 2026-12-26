// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";

import { QueryClient } from "@tanstack/react-query";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { I18nProvider } from "../../../../../../i18n/provider";
import { LeadForm } from "../lead-form-unfinished-save/lead-form";
import { openItemEditor, REPORT_ID, Wrapper } from "../tests/lead-status-overview.fixtures";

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

  it("keeps typed text on screen when the last assignment is removed meanwhile", async () => {
    const user = userEvent.setup();
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const page = (unassigned: boolean) => (
      <I18nProvider initialLocale="en">
        <Wrapper unassigned={unassigned} client={queryClient}>
          <LeadForm reportId={REPORT_ID} mode="overview" />
        </Wrapper>
      </I18nProvider>
    );
    const { rerender } = render(page(false));
    await openItemEditor(user, "Current work");
    const description = screen.getByRole("textbox", { name: /Description/ });
    await user.clear(description);
    await user.type(description, "Never saved text");

    rerender(page(true));
    await act(async () => {
      await queryClient.refetchQueries();
    });

    await screen.findByText("No products or activities are assigned to you");
    expect(
      await screen.findByText(
        "This reporting unit is no longer available. Your unsaved input is kept below.",
      ),
    ).toBeInTheDocument();
    expect(document.body).toHaveTextContent("Never saved text");
  });

  it("still reports a failed refresh above the loaded empty week", async () => {
    let failing = false;
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <I18nProvider initialLocale="en">
        <Wrapper unassigned client={queryClient} failOverview={() => failing}>
          <LeadForm reportId={REPORT_ID} mode="overview" />
        </Wrapper>
      </I18nProvider>,
    );
    await screen.findByRole("heading", {
      level: 1,
      name: "No products or activities are assigned to you",
    });

    failing = true;
    await act(async () => {
      await queryClient.refetchQueries({ queryKey: [["leadForm", "statusOverview"]] });
    });

    // The week could look unassigned precisely because its assignment did not
    // load, so the failed refresh must not stay silent behind the empty state.
    expect(
      await screen.findByText("Overview could not refresh. Showing the last loaded overview."),
    ).toBeInTheDocument();
  });
});
