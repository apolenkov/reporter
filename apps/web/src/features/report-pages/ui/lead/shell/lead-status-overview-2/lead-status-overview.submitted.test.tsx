import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";

import { LeadForm } from "../lead-form-unfinished-save/lead-form";
import {
  expectReadOnlyReasonWithoutVisibleDuplicate,
  REPORT_ID,
  Wrapper,
} from "../tests/lead-status-overview.fixtures";
vi.mock("next/navigation", () => ({
  usePathname: () => `/reporter/report/${REPORT_ID}`,
  useRouter: () => ({ replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
it("shows one lifecycle line without a visible read-only duplicate and keeps the legend and discussion in a submitted report", async () => {
  const user = userEvent.setup();
  render(
    <Wrapper submitted>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  expect(await screen.findByTestId("lead-report-status-line")).toHaveTextContent(
    "Submitted Fri, Sep 4, 12:00 PM UTC · read-only",
  );
  expectReadOnlyReasonWithoutVisibleDuplicate();
  expect(screen.queryByText("Click text to edit. Use status to answer a plan.")).toBeNull();
  expect(
    screen.queryByRole("button", {
      name: /Risk or decision|Choose outcome:/,
    }),
  ).toBeNull();
  expect(screen.queryByRole("textbox", { name: /Add what happened|Plan something/ })).toBeNull();
  const grid = screen.getByTestId("status-overview");
  expect(within(grid).queryByRole("button", { name: "Stage legend" })).toBeNull();
  expect(screen.queryByRole("region", { name: /Open work from earlier periods/ })).toBeNull();
  expect(within(grid).getByRole("group", { name: "Stage legend" })).toBeVisible();
  await user.click(
    within(grid).getByRole("button", {
      name: "Current work: View text, This week",
    }),
  );
  const panel = screen.getByRole("dialog", { name: "Item" });
  expect(
    within(panel)
      .getAllByRole("button")
      .map((button) => button.getAttribute("aria-label") ?? button.textContent),
  ).toEqual(["Discussion (0)", "Close"]);
  await user.click(within(panel).getByRole("button", { name: "Discussion (0)" }));
  expect(screen.getByRole("dialog", { name: "Discussion" })).toBeVisible();
});
