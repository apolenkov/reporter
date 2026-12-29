// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { showOnPhone } from "../../../../../../../shared/hooks/viewport/show-on-phone.test-support";
import { LeadForm } from "../../lead-form-unfinished-save/lead-form";
import { CARRY_ITEM } from "../guided-carry.fixtures";
import { REPORT_ID, SECOND_PROJECT_ID, Wrapper } from "../lead-status-overview.fixtures";

vi.mock("next/navigation", () => ({
  usePathname: () => `/reporter/report/${REPORT_ID}`,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

beforeEach(showOnPhone);
afterEach(() => {
  vi.unstubAllGlobals();
});

async function pressPhoneSubmit() {
  const user = userEvent.setup();
  const bar = await screen.findByTestId("lead-week-actions");
  await user.click(within(bar).getByRole("button", { name: "Next → Review" }));
  await screen.findByTestId("guided-preview-step");
  const submit = within(bar).getByRole("button", { name: "Submit report" });
  expect(submit).toHaveAttribute("aria-disabled", "false");
  await user.click(submit);
}

it("returns focus to the first blocker without opening confirmation on a phone", async () => {
  render(
    <Wrapper>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  await pressPhoneSubmit();
  const panel = screen.getByTestId("lead-submit-readiness");
  expect(panel.querySelector("[data-blocking-issues] > li")).toHaveFocus();
  expect(screen.queryByRole("alertdialog")).toBeNull();
});

it("opens confirmation with expandable stage names for a ready phone report", async () => {
  const item = { ...CARRY_ITEM, projectId: SECOND_PROJECT_ID, stageNames: ["Analysis"] };
  render(
    <Wrapper unsetAnalyticsStatus additionalItems={[item]}>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  await pressPhoneSubmit();
  const dialog = await screen.findByRole("alertdialog", { name: "Confirm submission" });
  const stage = within(dialog).getByText("Analytics / Analysis");
  expect(stage).not.toBeVisible();
  const summary = dialog.querySelector("summary");
  if (!summary) throw new Error("Expected a list of promoted statuses");
  await userEvent.click(summary);
  expect(stage).toBeVisible();
});
