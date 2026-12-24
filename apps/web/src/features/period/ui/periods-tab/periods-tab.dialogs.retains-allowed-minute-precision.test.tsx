import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";

import { expectDefined } from "../../../../test-utils/expect-defined.js";

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({
    back: () => undefined,
    forward: () => undefined,
    refresh: () => undefined,
    replace: () => undefined,
    push: () => undefined,
    prefetch: () => undefined,
  }),
  useSearchParams: () => new URLSearchParams(),
}));

// ----- mocks ---------------------------------------------------------

const toastSuccess = vi.fn();
const toastError = vi.fn();

vi.mock("sonner", () => ({
  toast: {
    success: (...args: unknown[]): void => {
      toastSuccess(...args);
    },
    error: (...args: unknown[]): void => {
      toastError(...args);
    },
    info: () => undefined,
  },
}));

import { openRow, renderTab } from "./periods-tab.test-harness";

it("retains allowed minute-precision deadline edits for an open envelope", async () => {
  const { captured } = renderTab();
  await userEvent.click(await screen.findByTestId(`action-edit-${openRow.id}`));
  fireEvent.change(screen.getByTestId("periods-create-deadline"), {
    target: { value: "2026-05-09T17:45" },
  });
  await userEvent.click(screen.getByTestId("periods-create-submit"));
  const update = expectDefined(captured["admin.updatePeriodManual"]);
  await waitFor(() => {
    expect(update.mutationFn).toHaveBeenCalledTimes(1);
  });
  expect(update.calls[0]).toMatchObject({
    reportId: openRow.id,
    deadline: new Date("2026-05-09T17:45:00.000Z"),
  });
});
