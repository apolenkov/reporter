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
      "No products are assigned to you yet",
      {
        hint: "Copy the request and send it to your administrator. Once a product or activity is assigned, you can fill in the report.",
        history: "Report history",
        copy: "Copy request to administrator",
        copied: "Request copied",
        request: "Hello! Please assign me a product or activity for my weekly report. Thank you.",
      },
    ],
    [
      "ru",
      "Вам пока не назначены продукты",
      {
        hint: "Скопируйте просьбу и отправьте её администратору. Когда вам назначат продукт или направление, можно будет заполнить отчёт.",
        history: "История отчётов",
        copy: "Скопировать просьбу администратору",
        copied: "Просьба скопирована",
        request:
          "Здравствуйте! Назначьте мне, пожалуйста, продукт или направление для еженедельного отчёта. Спасибо.",
      },
    ],
  ] as const;

  it.each(cases)(
    "shows only the next step and the way to the history (%s)",
    async (locale, title, texts) => {
      const user = userEvent.setup();
      render(
        <I18nProvider initialLocale={locale}>
          <Wrapper unassigned>
            <LeadForm reportId={REPORT_ID} mode="overview" />
          </Wrapper>
        </I18nProvider>,
      );

      const heading = await screen.findByRole("heading", { level: 1, name: title });
      expect(heading).toBeVisible();
      expect(heading.tagName).toBe("H1");
      expect(screen.getAllByRole("heading", { level: 1 })).toEqual([heading]);
      expect(heading).toHaveClass("text-2xl", "font-semibold", "tracking-tight", "text-foreground");
      expect(screen.getByText(texts.hint)).toBeVisible();
      const copy = screen.getByRole("button", { name: texts.copy });
      const history = screen.getByRole("link", { name: texts.history });
      expect(copy).toHaveAttribute("data-variant", "default");
      expect(history).toHaveAttribute("data-variant", "outline");
      expect(history).toHaveAttribute("href", "/reports");
      copy.focus();
      await user.keyboard("{Enter}");
      expect(await navigator.clipboard.readText()).toBe(texts.request);
      expect(await screen.findByText(texts.copied)).toBeVisible();
      expect(screen.queryByRole("alert")).toBeNull();
      await user.tab();
      expect(history).toHaveFocus();
      // No editor sections, no draft status, no Submit: the week holds nothing.
      expect(screen.queryByTestId("status-overview")).toBeNull();
      expect(screen.queryByTestId("overview-save-state")).toBeNull();
      expect(screen.queryByTestId("lead-completion-submit")).toBeNull();
    },
  );

  it("shows the prepared request if the clipboard refuses", async () => {
    const user = userEvent.setup();
    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValueOnce(new Error("clipboard denied"));
    render(
      <I18nProvider initialLocale="en">
        <Wrapper unassigned>
          <LeadForm reportId={REPORT_ID} mode="overview" />
        </Wrapper>
      </I18nProvider>,
    );
    await user.click(await screen.findByRole("button", { name: "Copy request to administrator" }));
    expect(
      await screen.findByText(
        "Could not copy. Copy the text manually: Hello! Please assign me a product or activity for my weekly report. Thank you.",
      ),
    ).toBeVisible();
  });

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

    await screen.findByText("No products are assigned to you yet");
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
      name: "No products are assigned to you yet",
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
