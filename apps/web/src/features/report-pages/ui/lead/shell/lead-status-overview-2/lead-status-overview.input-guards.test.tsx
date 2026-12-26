import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";

import { LeadForm } from "../lead-form-unfinished-save/lead-form";
import {
  ACTIVITY_ID,
  echoSaveDraft,
  REPORT_ID,
  Wrapper,
} from "../tests/lead-status-overview.fixtures";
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

async function holdList(saveDraft = echoSaveDraft()) {
  const user = userEvent.setup();
  render(
    <Wrapper withActivity saveDraft={saveDraft}>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  const field = await screen.findByRole("textbox", {
    name: "Add what happened — Payments, This week",
  });
  fireEvent.paste(field, { clipboardData: { getData: () => "Current work\nMore work" } });
  expect(screen.getByText("Add anyway")).toBeVisible();
  return user;
}

it.each(["pencil", "weekly fields", "other draft"])(
  "protects held lines during %s",
  async (action) => {
    const user = await holdList();
    if (action === "pencil")
      await user.click(screen.getByRole("button", { name: "Current work: Edit text, This week" }));
    if (action === "weekly fields") {
      await user.click(screen.getByTestId(`activity-fields-edit-${ACTIVITY_ID}`));
      await user.clear(screen.getByTestId(`activity-title-${ACTIVITY_ID}`));
    }
    if (action === "other draft")
      await user.type(
        screen.getByRole("textbox", { name: "Plan something — Payments, Next week" }),
        "X",
      );
    const panel = screen.getByText("Add anyway").closest<HTMLElement>('[role="status"]');
    if (!panel) throw new Error("Missing paste notice");
    const notice = within(panel);
    expect(notice.getByRole("button", { name: "Add anyway" })).toBeDisabled();
    expect(notice.getByRole("button", { name: "Cancel" })).toBeDisabled();
    expect(notice.getByText("Save or discard your changes first.")).toBeVisible();
    expect(screen.getByTestId("overview-save-state")).toHaveTextContent(/unsaved change/i);
  },
);

it("retains held lines after refused persistence", async () => {
  const response = Promise.withResolvers<never>();
  const save = echoSaveDraft().mockImplementationOnce(() => response.promise);
  const user = await holdList(save);
  await user.click(screen.getByText("Add anyway"));
  await waitFor(() => {
    expect(save).toHaveBeenCalled();
  });
  expect(screen.getByText("Add anyway")).toBeDisabled();
  expect(screen.getByText("Cancel")).toBeDisabled();
  response.reject(new Error("offline"));
  await waitFor(() => {
    expect(screen.getByTestId("overview-save-state")).toHaveTextContent(
      "Some changes are not saved",
    );
  });
  expect(screen.getByText("Add anyway")).toBeDisabled();
  const panel = screen.getByText("Add anyway").closest<HTMLElement>('[role="status"]');
  if (!panel) throw new Error("Missing paste notice");
  await user.click(within(panel).getByRole("button", { name: "Retry save" }));
  await waitFor(() => {
    expect(screen.queryByText("Add anyway")).toBeNull();
  });
  expect(save).toHaveBeenCalledTimes(2);
  expect(save.mock.calls[1]?.[0]).toEqual(save.mock.calls[0]?.[0]);
  expect(screen.getByText("More work")).toBeVisible();
});

it("releases held lines after a confirmed save", async () => {
  const save = echoSaveDraft();
  const user = await holdList(save);
  await user.click(screen.getByText("Add anyway"));
  await waitFor(() => {
    expect(screen.queryByText("Add anyway")).toBeNull();
  });
  expect(save).toHaveBeenCalledOnce();
  expect(screen.getByText("More work")).toBeVisible();
});

it("keeps the list when another save refuses the paste", async () => {
  const response = Promise.withResolvers<never>();
  const save = echoSaveDraft().mockImplementationOnce(() => response.promise);
  const user = await holdList(save);
  const next = screen.getByRole("textbox", { name: "Plan something — Payments, Next week" });
  fireEvent.paste(next, { clipboardData: { getData: () => "Plan A\nPlan B" } });
  await waitFor(() => {
    expect(save).toHaveBeenCalledOnce();
  });
  await user.click(screen.getByText("Add anyway"));
  await screen.findByText(/Could not save pasted items/);
  expect(screen.getByText("Add anyway")).toBeEnabled();
  expect(save).toHaveBeenCalledOnce();
  await user.click(screen.getByText("Cancel"));
  expect(screen.getByDisplayValue("Current work More work")).toHaveValue("Current work\nMore work");
});
