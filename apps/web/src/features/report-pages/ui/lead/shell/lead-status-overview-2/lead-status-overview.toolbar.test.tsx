import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";

import { expectDefined } from "../../../../../../test-utils/expect-defined.js";
import { LeadForm } from "../lead-form-unfinished-save/lead-form";
import { PROJECT_ID, REPORT_ID, Wrapper } from "../tests/lead-status-overview.fixtures";
vi.mock("next/navigation", () => ({
  usePathname: () => `/reporter/report/${REPORT_ID}`,
  useRouter: () => ({ replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
it("explains editing and sends blocked Submit to the readiness list", async () => {
  const user = userEvent.setup();
  render(
    <Wrapper currentCarriedOver>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  expect(await screen.findByRole("list", { name: "Report steps" })).toBeVisible();
  const blocked = screen.getByRole("button", { name: /Submit.*to fix/ });
  await user.click(blocked);
  expect(await screen.findByTestId("guided-preview-step")).toBeVisible();
  expect(
    within(screen.getByTestId("lead-submit-readiness")).getByRole("link", {
      name: /Review "Current work"/,
    }),
  ).toBeVisible();
});

it("links an unanswered plan to its outcome inside a collapsed unit and explains submission", async () => {
  const user = userEvent.setup();
  render(
    <Wrapper
      predecessorItem={{
        id: "a0000000-0000-4000-8000-000000000034",
        stableId: "a0000000-0000-4000-8000-000000000035",
        projectId: PROJECT_ID,
        activityId: null,
        type: "next",
        text: "Review test plan",
        tag: "delivery",
        workflowStatus: "planned",
        carriedOver: false,
        stageNames: ["Development"],
      }}
    >
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  expect(await screen.findByTestId("guided-carry-step")).toBeVisible();
  await user.click(screen.getByRole("button", { name: /2\. Write & plan/ }));
  await screen.findByRole("link", { name: "1 plan to answer" });
  expect(screen.getByText("0 of 1 answered")).toBeVisible();
  expect(
    within(screen.getByTestId("lead-submit-readiness")).getByText(/Plans without an answer/),
  ).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Edit details: Current work" }));
  const record = await screen.findByRole("dialog", { name: "Item" });
  await user.click(within(record).getByRole("button", { name: "More details" }));
  expect(screen.queryByRole("link", { name: "1 plan to answer" })).toBeNull();
  expect(screen.getByText("Save or cancel your changes to answer another plan.")).toBeVisible();
  // "More details" opens the item dialog above the record panel; the panel is
  // inert meanwhile and excluded from role queries. Close the dialogs top-down:
  // details first, then the record editor that reappears once inert lifts.
  const detailsDialog = expectDefined(screen.getAllByRole("dialog")[0]);
  await user.click(within(detailsDialog).getByRole("button", { name: "Cancel" }));
  const recordDialog = await screen.findByRole("dialog", { name: "Item" });
  await user.click(within(recordDialog).getByRole("button", { name: "Cancel" }));
  await user.click(screen.getByRole("button", { name: "Collapse Payments" }));
  await user.click(screen.getByRole("link", { name: "1 plan to answer" }));
  const choices = await screen.findByRole("group", {
    name: /How did it go. Review test plan/,
  });
  await waitFor(() => expect(within(choices).getByRole("button", { name: "Done" })).toHaveFocus());
});

it("keeps Report/Slides open on wide overview and inside View options on phones", async () => {
  render(
    <Wrapper>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  expect(await screen.findByRole("list", { name: "Report steps" })).toBeVisible();
  const toolbar = screen.getByRole("group", { name: "Context controls" });
  const desktopToggle = within(toolbar).getByTestId("overview-view-mode-desktop");
  const mobileToggle = within(toolbar).getByTestId("overview-view-mode-mobile");
  expect(desktopToggle).toHaveClass("hidden", "lg:block");
  expect(within(desktopToggle).getByRole("link", { name: "Slides" })).toHaveAttribute(
    "href",
    `/reporter/report/${REPORT_ID}?mode=slides`,
  );
  expect(mobileToggle).toHaveClass("lg:hidden");
  expect(within(mobileToggle).getByRole("link", { name: "Report" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  const summary = within(toolbar).getByText("View options");
  expect(summary).toHaveClass("rounded-[var(--radius-pill)]");
  expect(summary).not.toHaveClass("rounded-md");
});

it("counts a carried plan under submission blockers until the lead sets its status", async () => {
  const user = userEvent.setup();
  render(
    <Wrapper
      currentCarriedOver
      predecessorItem={{
        id: "a0000000-0000-4000-8000-000000000034",
        stableId: "a0000000-0000-4000-8000-000000000011",
        projectId: PROJECT_ID,
        activityId: null,
        type: "next",
        text: "Prior commitment",
        tag: "delivery",
        workflowStatus: "planned",
        carriedOver: false,
        stageNames: ["Development"],
      }}
    >
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  expect(await screen.findByText("0 of 1 answered")).toBeVisible();
  expect(screen.queryByRole("link", { name: /plans? to answer/ })).toBeNull();
  expect(screen.getByRole("button", { name: /Submit.*to fix/ })).toBeVisible();
  await user.click(screen.getByRole("button", { name: /Submit.*to fix/ }));
  const reviewLink = within(screen.getByTestId("lead-submit-readiness")).getByRole("link", {
    name: /Review "Current work"/,
  });
  expect(reviewLink).toBeVisible();
  await user.click(reviewLink);
  const status = await screen.findByRole("button", { name: "Status not set" });
  await user.click(status);
  await user.click(screen.getByRole("menuitem", { name: "In progress" }));
  expect(await screen.findByText("1 of 1 answered")).toBeVisible();
  expect(screen.queryByRole("link", { name: "1 plan to answer" })).toBeNull();
});
