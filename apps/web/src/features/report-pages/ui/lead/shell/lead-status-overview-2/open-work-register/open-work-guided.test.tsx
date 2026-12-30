import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";

import { LeadForm } from "../../lead-form-unfinished-save/lead-form";
import { CARRY_ITEM, carryRow, openWorkOf } from "../../tests/guided-carry.fixtures";
import { REPORT_ID, Wrapper } from "../../tests/lead-status-overview.fixtures";

vi.mock("next/navigation", () => ({
  usePathname: () => `/reporter/report/${REPORT_ID}`,
  useRouter: () => ({ replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

const follows = (first: Node, second: Node): boolean =>
  (first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;

it("keeps the writing step for an empty prior week and reports loading only on Last week", async () => {
  const history = Promise.withResolvers<undefined>();
  render(
    <Wrapper predecessorItems={[]} waitForOpenWork={history.promise}>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  const steps = await screen.findByRole("navigation", { name: "Weekly report steps" });
  const carry = within(steps).getByRole("button", { name: /last week/i });
  const write = within(steps).getByRole("button", { name: /this and next/i });
  expect(write).toHaveAttribute("aria-current", "step");
  const loading = /Checking earlier work. The list may be incomplete/u;
  expect(screen.queryByText(loading)).toBeNull();
  expect(screen.queryByTestId("guided-carry-step")).toBeNull();

  fireEvent.click(carry);
  expect(carry).toHaveAttribute("aria-current", "step");
  expect(screen.getAllByText(loading)).toHaveLength(1);
  expect(screen.getAllByTestId("guided-carry-loading-row").length).toBeGreaterThan(0);
  const empty = /No unfinished items remain from last week/u;
  expect(screen.queryByText(empty)).toBeNull();

  await act(async () => {
    history.resolve(undefined);
    await history.promise;
  });
  await waitFor(() => {
    expect(screen.getByText(empty)).toBeVisible();
  });
  expect(carry).toHaveAttribute("aria-current", "step");
  expect(screen.queryByText(loading)).toBeNull();
  expect(screen.queryByTestId("guided-carry-loading-row")).toBeNull();
});

it("reveals the ordered list and its count together after the initial history read", async () => {
  const history = Promise.withResolvers<undefined>();
  const older = openWorkOf({
    id: "a0000000-0000-4000-8000-000000000086",
    stableId: "01900000-0000-7000-8000-000000000086",
    text: "Harden payout retries",
    priorityRank: 1,
  });
  const closed = openWorkOf({
    id: "a0000000-0000-4000-8000-000000000087",
    stableId: "01900000-0000-7000-8000-000000000087",
    text: "Retire the old gateway",
    workflowStatus: "done",
  });
  render(
    <Wrapper
      predecessorItem={CARRY_ITEM}
      openWork={[older, closed]}
      waitForOpenWork={history.promise}
    >
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  const step = await screen.findByTestId("guided-carry-step");
  const tab = screen.getByRole("button", { name: /last week/i });
  expect(screen.getAllByTestId("guided-carry-loading-row").length).toBeGreaterThan(0);
  expect(within(step).queryByText(CARRY_ITEM.text)).toBeNull();
  expect(within(step).queryByRole("checkbox")).toBeNull();
  expect(within(step).queryByTestId("guided-marked-count")).toBeNull();
  expect(tab).not.toHaveTextContent("1");
  expect(tab).not.toHaveAccessibleDescription(/1 open|All handled/u);

  await act(async () => {
    history.resolve(undefined);
    await history.promise;
  });
  await within(step).findByText("Harden payout retries");
  const list = within(step).getByRole("list", { name: "Unfinished items from last week" });
  const first = carryRow(step, CARRY_ITEM.text);
  expect(first).toBeVisible();
  expect(tab).toHaveTextContent("2");
  expect(within(step).getByRole("checkbox", { name: "Select all" })).toBeEnabled();
  expect([...list.children]).toEqual([first, carryRow(step, "Harden payout retries")]);
  expect(screen.queryByTestId("guided-carry-loading-row")).toBeNull();
  const closedWork = screen.getByText("Completed and cancelled work (1)");
  expect(follows(step, closedWork)).toBe(true);
});
