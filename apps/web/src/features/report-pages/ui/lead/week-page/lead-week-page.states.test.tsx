// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { describe, expect, it, vi } from "vitest";

import { LeadForm } from "../shell/lead-form-unfinished-save/lead-form";
import { serverSortedSaveDraft } from "../shell/tests/guided-carry.fixtures";
import { REPORT_ID, Wrapper } from "../shell/tests/lead-status-overview.fixtures";

vi.mock("sonner", () => ({ toast: { info: vi.fn(), error: vi.fn(), success: vi.fn() } }));
vi.mock("next/navigation", () => ({
  usePathname: () => `/reporter/report/${REPORT_ID}`,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

async function renderPage(submitted = false): Promise<HTMLElement> {
  render(
    <Wrapper submitted={submitted}>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  return screen.findByTestId("lead-week-actions");
}

function expectFixAction(actions: HTMLElement) {
  const button = within(actions).getByRole("button", { name: "What to fix" });
  expect(button).toHaveAttribute("aria-disabled", "false");
  expect(button).toHaveClass("border-primary", "text-primary", "bg-card", "hover:bg-success");
  expect(button).not.toHaveClass("bg-secondary");
  expect(button.querySelector('[data-reserve-label="Submit"]')).toBeInTheDocument();
  return button;
}

describe("lead week page", () => {
  it("names the week, keeps one completion action and one save status, and drops the toolbar", async () => {
    const actions = await renderPage();

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Aug 31–Sep 6");
    expect(screen.getAllByTestId("lead-completion-submit")).toHaveLength(1);
    expect(actions).toContainElement(screen.getByTestId("lead-completion-submit"));
    expect(screen.getByTestId("overview-save-state")).toHaveAttribute("role", "status");
    expect(screen.queryByTestId("report-toolbar")).toBeNull();
    expect(screen.getByTestId("status-overview")).toHaveAttribute(
      "data-overview-variant",
      "week-page",
    );
  });

  it("keeps the same reserved status line without Undo after a successful save", async () => {
    const user = userEvent.setup();
    render(
      <Wrapper inputProvider saveDraft={serverSortedSaveDraft()}>
        <LeadForm reportId={REPORT_ID} mode="overview" />
      </Wrapper>,
    );
    const entry = await screen.findByRole("textbox", {
      name: "Add what happened — Payments, This week",
    });
    const line = screen.getByTestId("lead-report-status-line").closest(".min-h-12");
    const status = screen.getByTestId("overview-save-state");
    expect(line).toContainElement(status);
    expect(status).toHaveTextContent("All changes saved");
    expect(screen.queryByTestId("overview-undo-btn")).toBeNull();

    await user.type(entry, "Finished the review");
    expect(status).toHaveTextContent("1 unsaved change");
    await user.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => {
      expect(status).toHaveTextContent("All changes saved");
    });
    expect(screen.queryByTestId("overview-undo-btn")).toBeNull();
    expect(line).toHaveClass("min-h-12", "flex-wrap");
    expect(line).not.toHaveClass("h-12");
    expect(line).toContainElement(screen.getByTestId("overview-save-state"));
    expect(status).toHaveTextContent("All changes saved");
  });

  it("places pinned actions after the step in keyboard order", async () => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: query.includes("height >= 32rem"),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    try {
      const actions = await renderPage();
      const step = await screen.findByTestId("status-overview");
      expect(screen.getAllByTestId("lead-week-actions")).toHaveLength(1);
      expect(within(actions).getByRole("button", { name: "Next → Review" })).toBeVisible();
      expect(step.compareDocumentPosition(actions) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("blocks the next step while an entry is pending", async () => {
    const user = userEvent.setup();
    render(
      <Wrapper inputProvider>
        <LeadForm reportId={REPORT_ID} mode="overview" />
      </Wrapper>,
    );
    const entry = await screen.findByRole("textbox", {
      name: "Add what happened — Payments, This week",
    });
    await user.type(entry, "A");
    const button = screen.getByRole("button", { name: "Next → Review" });
    expect(button).toHaveAttribute("aria-disabled", "true");
    expect(button).toHaveClass("aria-disabled:bg-disabled", "aria-disabled:border-transparent");
    expect(button).not.toHaveClass("border-primary");
  });

  it("keeps the rare actions inside the more menu", async () => {
    const user = userEvent.setup();
    await renderPage();
    const menu = screen.getByTestId("lead-week-more");
    await user.click(within(menu).getByLabelText("More report actions"));

    expect(
      within(menu).getByRole("button", { name: "Fill from most recent submitted period" }),
    ).toBeInTheDocument();
    expect(within(menu).getByRole("combobox")).toBeInTheDocument();
    expect(within(menu).getByRole("group", { name: "Record visibility" })).toBeVisible();
    expect(within(menu).getByText(/Paste multiple lines/u)).toBeVisible();
  });

  it("keeps the fix list on the Review tab, not under the writing cards", async () => {
    const user = userEvent.setup();
    await renderPage();
    expect(screen.queryByTestId("lead-submit-readiness")).toBeNull();

    await user.click(screen.getByRole("button", { name: "Review" }));
    expect(await screen.findByTestId("lead-submit-readiness")).toBeVisible();
  });

  it("moves from Next to the list of fixes on the Review tab", async () => {
    const user = userEvent.setup();
    const actions = await renderPage();
    const next = within(actions).getByRole("button", { name: "Next → Review" });
    expect(next).toHaveAttribute("aria-disabled", "false");
    await user.click(next);
    expect(screen.getByRole("button", { current: "step" })).toHaveTextContent("Review");

    const first = screen
      .getByTestId("lead-submit-readiness")
      .querySelector("[data-blocking-issues] > li");
    expect(first).toHaveFocus();
    await user.click(expectFixAction(actions));

    const fixes = document.getElementById("overview-readiness");
    expect(first).toHaveFocus();
    expect(fixes).toContainElement(screen.getByTestId("lead-submit-readiness"));
    expect(toast.info).not.toHaveBeenCalled();
  });

  it("focuses the nearest fix on every press while already on Review", async () => {
    const user = userEvent.setup();
    const actions = await renderPage();
    await user.click(screen.getByRole("button", { name: "Review" }));
    const first = within(screen.getByTestId("lead-submit-readiness")).getAllByRole("listitem")[0];
    if (!first) throw new Error("Expected a blocker");
    const focus = vi.spyOn(first, "focus");
    const scroll = vi.spyOn(first, "scrollIntoView");
    for (const press of [1, 2]) {
      await user.click(within(actions).getByRole("button", { name: "What to fix" }));
      expect(first).toHaveFocus();
      expect(focus).toHaveBeenNthCalledWith(press, { preventScroll: true });
      expect(scroll).toHaveBeenNthCalledWith(press, { block: "nearest" });
    }
  });

  it("replaces Submit with the way back once the report is submitted", async () => {
    const actions = await renderPage(true);

    expect(screen.queryByTestId("lead-completion-submit")).toBeNull();
    expect(within(actions).getByRole("button", { name: "Request reopen" })).toBeInTheDocument();
    expect(screen.queryByTestId("overview-save-state")).toBeNull();
    expect(screen.getByTestId("lead-report-status-line")).toHaveTextContent("Submitted");
    expect(screen.getByTestId("status-overview")).toHaveAttribute(
      "data-overview-variant",
      "week-page",
    );
    expect(screen.queryByRole("textbox")).toBeNull();
  });
});
