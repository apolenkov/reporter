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
  const blocked = screen.getByRole("button", { name: "What to fix" });
  await user.click(blocked);
  expect(await screen.findByTestId("guided-preview-step")).toBeVisible();
  expect(
    within(screen.getByTestId("lead-submit-readiness")).getByRole("link", {
      name: /Review "Current work"/,
    }),
  ).toBeVisible();
});

it("keeps unanswered plans on Last week and explains submission on Review", async () => {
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
  await user.click(screen.getByRole("button", { name: "This and next" }));
  expect(screen.queryByRole("link", { name: "1 plan to answer" })).toBeNull();
  expect(screen.queryByText("0 of 1 answered")).toBeNull();
  // The submission explanation lives on the Review tab; the write tab stays clean.
  await user.click(screen.getByRole("button", { name: "Review" }));
  expect(
    within(await screen.findByTestId("lead-submit-readiness")).getByText(/Plans without an answer/),
  ).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "This and next" }));
  expect(screen.queryByRole("link", { name: "1 plan to answer" })).toBeNull();
  await user.click(screen.getByRole("button", { name: "Edit details: Current work" }));
  const record = await screen.findByRole("dialog", { name: "Item" });
  await user.click(within(record).getByRole("button", { name: "More details" }));
  expect(screen.queryByRole("link", { name: "1 plan to answer" })).toBeNull();
  expect(screen.queryByText("Save or cancel your changes to answer another plan.")).toBeNull();
  // "More details" opens the item dialog above the record panel; the panel is
  // inert meanwhile and excluded from role queries. Close the dialogs top-down:
  // details first, then the record editor that reappears once inert lifts.
  const detailsDialog = expectDefined(screen.getAllByRole("dialog")[0]);
  await user.click(within(detailsDialog).getByRole("button", { name: "Cancel" }));
  const recordDialog = await screen.findByRole("dialog", { name: "Item" });
  await user.click(within(recordDialog).getByRole("button", { name: "Cancel" }));
  await user.click(screen.getByRole("button", { name: "Collapse Payments" }));
  await user.click(screen.getByRole("button", { name: /^Last week/ }));
  const choices = await screen.findByRole("group", {
    name: /How did it go. Review test plan/,
  });
  await waitFor(() => {
    expect(within(choices).getByRole("button", { name: "Done" })).toBeEnabled();
  });
});

it("offers Slides beside the title and, for phones, inside the more menu", async () => {
  render(
    <Wrapper>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  expect(await screen.findByRole("list", { name: "Report steps" })).toBeVisible();
  const menu = screen.getByTestId("lead-week-more");
  const slides = within(screen.getByTestId("lead-week-actions")).getAllByRole("link", {
    name: "Slides",
  });
  expect(slides).toHaveLength(2);
  for (const link of slides) {
    expect(link).toHaveAttribute("href", `/reporter/report/${REPORT_ID}?mode=slides`);
  }
  const [inMenu] = slides.filter((link) => menu.contains(link));
  expect(inMenu).toHaveClass("md:hidden");
  expect(
    within(menu).getByRole("combobox", { name: /select reporting period/i }),
  ).toBeInTheDocument();
  expect(within(menu).getByRole("group", { name: "Record visibility" })).toBeInTheDocument();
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
  await screen.findByTestId("lead-status-overview-page");
  expect(screen.queryByText("0 of 1 answered")).toBeNull();
  expect(screen.queryByRole("link", { name: /plans? to answer/ })).toBeNull();
  expect(screen.getByRole("button", { name: "What to fix" })).toBeVisible();
  await user.click(screen.getByRole("button", { name: "What to fix" }));
  const reviewLink = within(screen.getByTestId("lead-submit-readiness")).getByRole("link", {
    name: /Review "Current work"/,
  });
  expect(reviewLink).toBeVisible();
  await user.click(reviewLink);
  const status = await screen.findByRole("button", { name: "Status not set" });
  await user.click(status);
  await user.click(screen.getByRole("menuitem", { name: "In progress" }));
  await waitFor(() => {
    expect(screen.queryByRole("button", { name: "Status not set" })).toBeNull();
  });
  expect(screen.queryByText("1 of 1 answered")).toBeNull();
  expect(screen.queryByRole("link", { name: "1 plan to answer" })).toBeNull();
});
