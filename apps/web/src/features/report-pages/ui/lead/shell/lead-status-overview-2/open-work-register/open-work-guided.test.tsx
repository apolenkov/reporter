import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";

import { LeadForm } from "../../lead-form-unfinished-save/lead-form";
import { REPORT_ID, Wrapper } from "../../tests/lead-status-overview.fixtures";

vi.mock("next/navigation", () => ({
  usePathname: () => `/reporter/report/${REPORT_ID}`,
  useRouter: () => ({ replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

it("keeps the writing step for an empty prior week and reports loading once on either step", async () => {
  const history = Promise.withResolvers<undefined>();
  render(
    <Wrapper waitForOpenWork={history.promise}>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  const steps = await screen.findByRole("navigation", { name: "Weekly report steps" });
  const carry = within(steps).getByRole("button", { name: /last week/i });
  const write = within(steps).getByRole("button", { name: /this and next/i });
  expect(write).toHaveAttribute("aria-current", "step");
  const loading = /Checking earlier work. The list may be incomplete/u;
  expect(screen.getByText(loading)).toBeVisible();
  expect(screen.queryByTestId("guided-carry-step")).toBeNull();

  fireEvent.click(carry);
  expect(carry).toHaveAttribute("aria-current", "step");
  expect(screen.queryByText(loading)).toBeNull();
  expect(screen.getByText(/Earlier work is not fully loaded yet/u)).toBeVisible();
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
  expect(screen.queryByText(/Earlier work is not fully loaded yet/u)).toBeNull();
});
