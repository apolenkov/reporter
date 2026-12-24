import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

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

import {
  makeRow,
  openRow,
  publishedFresh,
  publishedStale,
  renderTab,
} from "./periods-tab.test-harness";

// ----- tests ---------------------------------------------------------

describe("PeriodsTab", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("keeps a failed reopen available for retry", async () => {
    const user = userEvent.setup();
    const { captured } = renderTab();
    const reopenEntry = expectDefined(captured["period.reopen"]);
    reopenEntry.mutationFn
      .mockRejectedValueOnce(new Error("Reopen denied"))
      .mockResolvedValueOnce({ success: true });

    await user.click(await screen.findByTestId(`action-reopen-${publishedFresh.id}`));
    await user.click(screen.getByRole("button", { name: "Reopen period" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Failed to reopen period");
    expect(toastError).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Retry" }));

    await waitFor(() => {
      expect(reopenEntry.mutationFn).toHaveBeenCalledTimes(2);
    });
    await waitFor(() => {
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    });
  });

  it("renders action-menu triggers for active rows", async () => {
    renderTab();
    await waitFor(() => {
      expect(screen.getByTestId(`action-edit-${openRow.id}`)).toBeInTheDocument();
    });
    for (const id of [openRow.id, publishedFresh.id, publishedStale.id]) {
      expect(screen.getByTestId(`action-menu-trigger-${id}`)).toBeInTheDocument();
    }
  });

  it('reopened-status published rows render the "(reopened)" badge', async () => {
    renderTab({
      active: [
        makeRow({
          id: "11111111-1111-4111-8111-111111111199",
          periodState: "open",
          periodStatus: "reopened",
        }),
      ],
    });
    await waitFor(() => {
      expect(
        screen.getByTestId("periods-row-11111111-1111-4111-8111-111111111199-reopened-badge"),
      ).toBeInTheDocument();
    });
  });

  it("progress badge shows em-dash when totalCount=0 (new period, no sections yet)", async () => {
    renderTab({
      active: [
        makeRow({
          id: "11111111-1111-4111-8111-111111111188",
          totalCount: 0,
          submittedCount: 0,
        }),
      ],
    });
    await waitFor(() => {
      expect(
        screen.getByTestId("periods-row-11111111-1111-4111-8111-111111111188-progress"),
      ).toHaveTextContent("—");
    });
  });
});

// ---------------------------------------------------------------------
// «Add period» button + dialog
// ---------------------------------------------------------------------

describe("PeriodsTab — «Add period» dialog", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders the «Add period» button in the tab header and opens the dialog on click", async () => {
    const user = userEvent.setup();
    renderTab();

    const newBtn = await screen.findByTestId("periods-new-button");
    expect(newBtn).toBeInTheDocument();
    expect(newBtn).toHaveTextContent(/add period/i);

    await user.click(newBtn);
    expect(screen.getByTestId("periods-create-dialog")).toBeInTheDocument();
    // Start input pre-fills with a YYYY-MM-DD value —
    // we don't pin the exact date to keep the test stable across runs;
    // just assert the format is what the server expects.
    const startInput = screen.getByTestId<HTMLInputElement>("periods-create-start");
    expect(startInput.value).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("submits createPeriodManual with a non-Monday periodStart value and dismisses on success", async () => {
    const user = userEvent.setup();
    const { captured } = renderTab();

    await user.click(await screen.findByTestId("periods-new-button"));

    // Override the default start so the assertion is precise.
    const startInput = screen.getByTestId<HTMLInputElement>("periods-create-start");
    await user.clear(startInput);
    await user.type(startInput, "2026-05-20");

    const labelInput = screen.getByTestId("periods-create-label");
    await user.type(labelInput, "Sprint 12");

    await user.click(screen.getByTestId("periods-create-submit"));

    const createPeriodManualEntry = expectDefined(captured["admin.createPeriodManual"]);
    await waitFor(() => {
      expect(createPeriodManualEntry.mutationFn).toHaveBeenCalledTimes(1);
    });

    const payload = createPeriodManualEntry.mutationFn.mock.calls[0]?.[0] as {
      periodStart: Date;
      weekLabel?: string;
    };
    // Submitted as UTC midnight (matches the server's date frame).
    expect(payload.periodStart.toISOString()).toBe("2026-05-20T00:00:00.000Z");
    expect(payload.weekLabel).toBe("Sprint 12");
    // Dialog closes after success.
    await waitFor(() => {
      expect(screen.queryByTestId("periods-create-dialog")).not.toBeInTheDocument();
    });
  });

  // Row actions are inline icons, not a dropdown, so there is nothing to
  // portal and no portal test here.
});
