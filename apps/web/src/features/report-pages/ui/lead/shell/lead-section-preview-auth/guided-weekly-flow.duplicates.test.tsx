import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReportSectionReadModel } from "@weeklyreport/shared";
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
  useSearchParams: () => new URLSearchParams("step=preview"),
}));

const repeated = {
  id: "a0000000-0000-4000-8000-000000000071",
  stableId: "a0000000-0000-4000-8000-000000000072",
  projectId: PROJECT_ID,
  activityId: null,
  type: "current",
  text: "CURRENT   work",
  tag: "delivery",
  workflowStatus: "in_progress",
  carriedOver: false,
  stageNames: ["Development"],
} satisfies ReportSectionReadModel["items"][number];

const otherProduct = {
  ...repeated,
  id: "a0000000-0000-4000-8000-000000000073",
  stableId: "a0000000-0000-4000-8000-000000000074",
  projectId: SECOND_PROJECT_ID,
  text: "Current work",
};

function showReview(items: ReportSectionReadModel["items"]) {
  return render(
    <Wrapper additionalItems={items}>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
}

it("links a saved repeat to its title without blocking confirmation", async () => {
  showReview([otherProduct, repeated]);
  const summary = await screen.findByTestId("lead-submit-readiness");
  const link = within(summary).getByRole("link", { name: /1 duplicate entry.*Payments/u });
  expect(screen.getByRole("button", { name: "Submit" })).toHaveAttribute("aria-disabled", "false");
  fireEvent.click(link);
  await waitFor(() => {
    expect(document.activeElement).toHaveAttribute(
      "data-overview-focus",
      `title:current:${repeated.stableId}`,
    );
  });
});

it("ignores matches across products and weeks after the duplicate is removed", async () => {
  const separate = [
    otherProduct,
    {
      ...repeated,
      id: crypto.randomUUID(),
      stableId: crypto.randomUUID(),
      type: "next" as const,
      workflowStatus: "planned" as const,
      text: "Current work",
    },
  ];
  const review = showReview([...separate, repeated]);
  expect(await screen.findByRole("link", { name: /1 duplicate entry.*Payments/u })).toBeVisible();
  review.unmount();
  showReview(separate);
  const summary = await screen.findByTestId("lead-submit-readiness");
  expect(within(summary).queryByText(/duplicate (?:entry|entries)/iu)).toBeNull();
});
