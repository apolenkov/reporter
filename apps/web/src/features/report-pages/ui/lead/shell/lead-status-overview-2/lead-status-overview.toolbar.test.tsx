import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";

import { LeadForm } from "../lead-form-unfinished-save/lead-form";
import {
  PROJECT_ID,
  REPORT_ID,
  SECOND_PROJECT_ID,
  Wrapper,
} from "../tests/lead-status-overview.fixtures";
vi.mock("next/navigation", () => ({
  usePathname: () => `/reporter/report/${REPORT_ID}`,
  useRouter: () => ({ replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
it("opens both counted fixes from Review even with a correction inside an open card", async () => {
  const user = userEvent.setup();
  render(
    <Wrapper currentCarriedOver>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  expect(await screen.findByRole("list", { name: "Report steps" })).toBeVisible();
  const review = screen.getByRole("button", { name: "Review" });
  expect(review).toHaveAccessibleDescription(/2 to fix/u);
  review.focus();
  await user.keyboard("{Enter}");
  const summary = screen.getByTestId("lead-submit-readiness");
  expect(within(summary).getAllByRole("link")).toHaveLength(2);
  expect(summary.querySelector("li")).toHaveFocus();
  expect(
    screen.getByRole("button", {
      name: "Review status of carried-over work “Current work” in the editor",
    }),
  ).toBeVisible();
  const carried = within(summary).getByRole("link", {
    name: /Confirm the status of carried-over work/,
  });
  await user.click(carried);
  expect(await screen.findByRole("button", { name: "Carried status unconfirmed" })).toHaveFocus();
  await user.click(screen.getByRole("button", { name: "Review" }));
  await user.click(
    screen.getByRole("link", { name: "Product Analytics needs at least one Current Week item." }),
  );
  expect(
    screen.getByRole("textbox", { name: "Add what happened — Analytics, This week" }),
  ).toHaveFocus();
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
  expect(screen.queryByRole("link", { name: "1 plan to answer" })).toBeNull();
  expect(screen.queryByText("Save or cancel your changes to answer another plan.")).toBeNull();
  expect(screen.getAllByRole("dialog")).toEqual([record]);
  await user.click(within(record).getByRole("button", { name: "Cancel" }));
  await user.click(screen.getByRole("button", { name: "Collapse Payments" }));
  await user.click(screen.getByRole("button", { name: /^Last week/ }));
  const outcome = await screen.findByRole("button", { name: /^What about it. Review test plan/ });
  await waitFor(() => {
    expect(outcome).toBeEnabled();
  });
});

it("offers a single report and slides switch beside the week title", async () => {
  render(
    <Wrapper>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  expect(await screen.findByRole("list", { name: "Report steps" })).toBeVisible();
  const menu = screen.getByTestId("lead-week-more");
  const actions = within(screen.getByTestId("lead-week-actions"));
  const toggle = within(actions.getByRole("group", { name: "View mode" }));
  const slides = toggle.getByRole("link", { name: "Slides" });
  expect(screen.getAllByRole("link", { name: "Slides" })).toHaveLength(1);
  expect(slides).toHaveAttribute("href", `/reporter/report/${REPORT_ID}?mode=slides`);
  expect(slides).not.toHaveAttribute("aria-current");
  expect(toggle.getByRole("link", { name: "Report" })).toHaveAttribute("aria-current", "page");
  expect(within(menu).queryByRole("link", { name: "Slides" })).toBeNull();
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
      additionalItems={[
        {
          id: "a0000000-0000-4000-8000-000000000082",
          stableId: "b0000000-0000-4000-8000-000000000082",
          projectId: SECOND_PROJECT_ID,
          activityId: null,
          type: "current",
          text: "Checked the weekly totals",
          tag: "delivery",
          workflowStatus: "done",
          carriedOver: false,
          stageNames: ["Analysis"],
        },
      ]}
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
  expect(screen.getByRole("button", { name: "Next → Review" })).toBeVisible();
  await user.click(screen.getByRole("button", { name: "Next → Review" }));
  const clarify = await screen.findByRole("button", {
    name: "Review status of carried-over work “Current work” in the editor",
  });
  expect(clarify).toBeVisible();
  // With Analytics filled in, the carried item is the only submission blocker.
  expect(screen.getByTestId("lead-submit-readiness").querySelector("li")).toHaveFocus();
  await user.click(screen.getByRole("button", { name: "Collapse Payments" }));
  const reviewLink = within(screen.getByTestId("lead-submit-readiness")).getByRole("link", {
    name: /Confirm the status of carried-over work “Current work”/,
  });
  expect(reviewLink).toBeVisible();
  await user.click(reviewLink);
  const status = await screen.findByRole("button", { name: "Carried status unconfirmed" });
  await user.click(status);
  await user.click(screen.getByRole("menuitem", { name: "In progress" }));
  await waitFor(() => {
    expect(screen.queryByRole("button", { name: "Carried status unconfirmed" })).toBeNull();
  });
  expect(screen.queryByText("1 of 1 answered")).toBeNull();
  expect(screen.queryByRole("link", { name: "1 plan to answer" })).toBeNull();
});

it("keeps the space of unavailable edit actions behind the dialog", async () => {
  const user = userEvent.setup();
  const { container } = render(
    <Wrapper>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  const details = await screen.findByRole("button", { name: "Edit details: Current work" });
  const edits = container.querySelectorAll("[data-overview-detail-action]");
  const reserved = () => container.querySelectorAll("[data-reserved-edit]");
  expect(reserved()).toHaveLength(0);
  await user.click(details);
  const dialog = await screen.findByRole("dialog");
  expect(container.querySelectorAll("[data-overview-detail-action]")).toHaveLength(0);
  expect(reserved()).toHaveLength(edits.length);
  await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
  expect(reserved()).toHaveLength(0);
  expect(container.querySelectorAll("[data-overview-detail-action]")).toHaveLength(edits.length);
});

it("keeps the background row unchanged while typing in the modal editor", async () => {
  const user = userEvent.setup();
  render(
    <Wrapper>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  const opener = await screen.findByRole("button", { name: "Edit details: Current work" });
  const row = opener.closest("[data-overview-item-preview]");
  await user.click(opener);
  const field = await screen.findByRole("textbox", { name: /^Description/ });
  await user.type(field, " revised");
  expect(field).toHaveValue("Current work revised");
  expect(row).not.toHaveTextContent("Not saved");
  await user.keyboard("{Escape}");
  const confirmation = await screen.findByRole("alertdialog");
  expect(confirmation).toBeVisible();
  await user.click(within(confirmation).getByRole("button", { name: "Keep editing" }));
  expect(screen.queryByRole("alertdialog")).toBeNull();
  expect(screen.getByRole("dialog", { name: "Item" })).toBeVisible();
  expect(field).toBeVisible();
  expect(field).toHaveValue("Current work revised");
  expect(row).toHaveTextContent("Current work");
  expect(row).not.toHaveTextContent("revised");
});
