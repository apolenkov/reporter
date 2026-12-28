import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";

import { LeadForm } from "../../lead-form-unfinished-save/lead-form";
import {
  answerField,
  CARRY_ITEM,
  carryRow,
  choose,
  serverSortedSaveDraft,
} from "../../tests/guided-carry.fixtures";
import { REPORT_ID, Wrapper } from "../../tests/lead-status-overview.fixtures";

vi.mock("next/navigation", () => ({
  usePathname: () => `/reporter/report/${REPORT_ID}`,
  useRouter: () => ({ replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

it("leaves an untouched carry open without a conflict after retrying another work", async () => {
  const user = userEvent.setup();
  const other = {
    ...CARRY_ITEM,
    id: crypto.randomUUID(),
    stableId: crypto.randomUUID(),
    text: "Reconcile charges",
  };
  const predecessors = [CARRY_ITEM, other];
  const carried = predecessors.map((item) => ({
    ...item,
    id: crypto.randomUUID(),
    carriedOver: true,
  }));
  const saveDraft = vi
    .fn(serverSortedSaveDraft())
    .mockRejectedValueOnce(new Error("network unavailable"));
  render(
    <Wrapper predecessorItems={predecessors} additionalItems={carried} saveDraft={saveDraft}>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  await user.click(await screen.findByRole("button", { name: /^Last week/ }));
  const step = await screen.findByTestId("guided-carry-step");
  for (const { text } of predecessors) {
    await waitFor(() => {
      expect(answerField(text)).toBeEnabled();
    });
    await choose(user, answerField(text), "Done");
    await within(carryRow(step, text)).findByRole("alert");
  }
  expect(within(carryRow(step, other.text)).getByRole("alert")).toHaveTextContent(
    "Press Retry save, then answer again.",
  );
  await user.click(screen.getByRole("button", { name: "Retry save" }));
  const summary = await within(step).findByTestId("guided-carried-summary");
  expect(within(summary).getByText(CARRY_ITEM.text).closest("li")).toHaveTextContent("Done");
  expect(answerField(other.text)).toBeEnabled();
  expect(step).not.toHaveTextContent("A different answer was saved");
  expect(saveDraft).toHaveBeenCalledTimes(2);
});
