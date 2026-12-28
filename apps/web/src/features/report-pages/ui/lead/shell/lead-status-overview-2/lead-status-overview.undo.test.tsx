import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReportSectionReadModel } from "@weeklyreport/shared";
import { toast } from "sonner";
import { expect, it, vi } from "vitest";

import { LeadForm } from "../lead-form-unfinished-save/lead-form";
import {
  echoSaveDraft,
  itemPreview,
  REPORT_ID,
  Wrapper,
} from "../tests/lead-status-overview.fixtures";

vi.mock("next/navigation", () => ({
  usePathname: () => `/reporter/report/${REPORT_ID}`,
  useRouter: () => ({ replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

it("offers Undo after an acknowledged deletion and restores the exact saved entry", async () => {
  const user = userEvent.setup();
  const success = vi.spyOn(toast, "success");
  const save = echoSaveDraft();
  render(
    <Wrapper saveDraft={save} extraCurrentRow>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  await user.click(
    within(await itemPreview("Current work")).getByRole("button", {
      name: /^Edit details:/,
    }),
  );
  await user.click(screen.getByRole("button", { name: "Delete" }));
  const confirm = screen.getByRole("alertdialog", {
    name: "Delete this item?",
  });
  expect(save).not.toHaveBeenCalled();
  await user.click(within(confirm).getByRole("button", { name: "Delete" }));
  await waitFor(() => {
    expect(success.mock.calls.some(([message]) => message === "Entry deleted")).toBe(true);
  });
  const action = success.mock.calls.find(([message]) => message === "Entry deleted")?.[1]?.action;
  if (!action || typeof action !== "object" || !("onClick" in action))
    throw new Error("Missing Undo action");
  const before = save.mock.calls[0]?.[1];
  if (!before) throw new Error("Missing initial section");
  render(<button onClick={action.onClick}>Undo saved deletion</button>);
  await user.click(screen.getByRole("button", { name: "Undo saved deletion" }));
  await waitFor(() => {
    expect(save).toHaveBeenCalledTimes(2);
  });
  const input = save.mock.calls[1]?.[0];
  const restored = (input as Pick<ReportSectionReadModel, "items">).items.find(
    (row) => row.text === "Current work",
  );
  expect(restored).toMatchObject({
    stableId: before.items.find((row) => row.text === "Current work")?.stableId,
    workflowStatus: "in_progress",
    stageNames: ["Development"],
  });
  const first = await itemPreview("Current work");
  const second = await itemPreview("Second current work");
  expect(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

it("restores a discarded draft to its editor without writing or replacing newer input", async () => {
  const user = userEvent.setup();
  const success = vi.spyOn(toast, "success");
  const error = vi.spyOn(toast, "error");
  const save = echoSaveDraft();
  render(
    <Wrapper saveDraft={save}>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  const trigger = within(await itemPreview("Current work")).getByRole("button", {
    name: /Edit details:/,
  });
  await user.click(trigger);
  await user.type(screen.getByRole("textbox", { name: /^Description/ }), " retained{Escape}");
  await user.click(
    within(screen.getByRole("alertdialog")).getByRole("button", {
      name: "Discard",
    }),
  );
  await waitFor(() => {
    expect(screen.queryByRole("dialog", { name: "Item" })).toBeNull();
  });
  const offer = success.mock.calls.find(([message]) => message === "Draft discarded.")?.[1]?.action;
  if (!offer || typeof offer !== "object" || !("onClick" in offer))
    throw new Error("Missing Undo for discarded draft");
  render(<button onClick={offer.onClick}>Restore discarded draft</button>);
  await user.click(
    within(await itemPreview("Current work")).getByRole("button", {
      name: /Edit details:/,
    }),
  );
  const record = await screen.findByRole("dialog", { name: "Item" });
  await user.type(within(record).getByRole("textbox", { name: /^Description/ }), " newer");
  // The open window makes the page behind it inert, so the action is called directly.
  fireEvent.click(screen.getByRole("button", { name: "Restore discarded draft", hidden: true }));
  expect(screen.getByRole("textbox", { name: /^Description/ })).toHaveValue("Current work newer");
  expect(error).toHaveBeenCalledWith("Cannot put back now: save or close the open editor first.");
  await user.click(screen.getByRole("button", { name: "Cancel" }));
  await user.click(
    within(screen.getByRole("alertdialog")).getByRole("button", {
      name: "Discard",
    }),
  );
  await user.click(screen.getByRole("button", { name: "Restore discarded draft" }));
  expect(screen.getByRole("textbox", { name: /^Description/ })).toHaveValue(
    "Current work retained",
  );
  expect(save).not.toHaveBeenCalled();
});
