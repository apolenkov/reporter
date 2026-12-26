import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";

import { LeadForm } from "../lead-form-unfinished-save/lead-form";
import { ACTIVITY_ID, REPORT_ID, Wrapper } from "../tests/lead-status-overview.fixtures";
vi.mock("next/navigation", () => ({
  usePathname: () => `/reporter/report/${REPORT_ID}`,
  useRouter: () => ({ replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

it("keeps weekly fields mounted when Submit is pressed", async () => {
  const user = userEvent.setup();
  render(
    <Wrapper withActivity>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  await user.click(await screen.findByTestId(`activity-fields-edit-${ACTIVITY_ID}`));
  const title = screen.getByTestId(`activity-title-${ACTIVITY_ID}`);
  await user.clear(title);
  await user.type(title, "Pending title");
  await user.click(screen.getByTestId("lead-completion-submit"));
  expect(screen.queryByTestId("guided-preview-step")).toBeNull();
  expect(title).toBeVisible();
  expect(title).toHaveValue("Pending title");
  expect(screen.getByTestId("overview-save-state")).toHaveTextContent(/unsaved change/i);
});

it("keeps a declined duplicate paste as an unsaved draft", async () => {
  const user = userEvent.setup();
  render(
    <Wrapper>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  const field = await screen.findByRole("textbox", {
    name: "Add what happened — Payments, This week",
  });
  const block = "Current work\nMore work";
  fireEvent.paste(field, { clipboardData: { getData: () => block } });
  expect(screen.getByTestId("overview-save-state")).toHaveTextContent(/unsaved change/i);
  await user.click(screen.getByTestId("lead-completion-submit"));
  expect(screen.queryByTestId("guided-preview-step")).toBeNull();
  await user.click(screen.getByRole("button", { name: "Cancel" }));
  expect(screen.getByTestId("overview-save-state")).toHaveTextContent(/unsaved change/i);
  const submit = screen.getByTestId("lead-completion-submit");
  expect(submit).toHaveAttribute("aria-disabled", "true");
  await user.click(submit);
  await user.click(screen.getByRole("button", { name: "Review" }));
  expect(screen.queryByTestId("guided-preview-step")).toBeNull();
  expect(screen.getByDisplayValue(block.replace("\n", " "))).toBeVisible();
  expect(screen.getByDisplayValue(block.replace("\n", " "))).toHaveValue(block);
});

it("opens a folded card when clarifying a record", async () => {
  const user = userEvent.setup();
  render(
    <Wrapper currentCarriedOver>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  await screen.findByRole("navigation", { name: "Weekly report steps" });
  await user.click(screen.getByRole("button", { name: "Collapse Payments" }));
  await user.click(screen.getByRole("button", { name: "Review" }));
  const preview = await screen.findByTestId("guided-preview-step");
  await user.click(within(preview).getByRole("button", { name: "Clarify: Current work" }));
  expect(screen.getByRole("button", { name: "Collapse Payments" })).toHaveAttribute(
    "aria-expanded",
    "true",
  );
  const record = screen.getByRole("dialog", { name: "Item" });
  expect(within(record).getByRole("textbox", { name: "Item text" })).toHaveValue("Current work");
});
