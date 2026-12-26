import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { afterEach, expect, it, vi } from "vitest";

import { LeadForm } from "../lead-form-unfinished-save/lead-form";
import {
  echoSaveDraft,
  itemPreview,
  openMoveMenu,
  REPORT_ID,
  Wrapper,
} from "../tests/lead-status-overview.fixtures";

vi.mock("next/navigation", () => ({
  usePathname: () => `/reporter/report/${REPORT_ID}`,
  useRouter: () => ({ replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
afterEach(() => vi.unstubAllGlobals());

it.each([false, true])(
  "focuses the confirmed destination and keeps the phone tab until Show (phone %s)",
  async (phone) => {
    if (phone)
      vi.stubGlobal(
        "ResizeObserver",
        vi.fn(function (callback: ResizeObserverCallback) {
          const observer: ResizeObserver = {
            observe: (target: Element) => {
              if (target.classList.contains("overview-table"))
                callback([{ contentRect: { width: 375 } }] as ResizeObserverEntry[], observer);
            },
            unobserve: vi.fn(),
            disconnect: vi.fn(),
          };
          return observer;
        }),
      );
    const user = userEvent.setup();
    const success = vi.spyOn(toast, "success");
    render(
      <Wrapper saveDraft={echoSaveDraft()}>
        <LeadForm reportId={REPORT_ID} mode="overview" />
      </Wrapper>,
    );
    await user.click(await openMoveMenu("Current work", "next week"));
    await waitFor(() => {
      expect(
        success.mock.calls.find(([message]) => message === "Moved to Next week.")?.[1],
      ).toMatchObject({ action: { label: "Undo" } });
    });
    if (phone) {
      expect(screen.queryByRole("tablist")).toBeNull();
      expect(screen.queryByRole("tab")).toBeNull();
    }
    await waitFor(() => {
      expect(
        screen.getByRole("button", {
          name: "Current work: Edit text, Next week",
        }),
      ).toHaveFocus();
    });
  },
);

it("confirms a Current item with a saved next step in place and clears carriedOver", async () => {
  const saveDraft = echoSaveDraft();
  const success = vi.spyOn(toast, "success");
  render(
    <Wrapper currentCarriedOver legacyNextText="Legacy next-week plan" saveDraft={saveDraft}>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );

  const preview = await itemPreview("Current work");
  preview.focus();
  vi.useFakeTimers();
  try {
    fireEvent.keyDown(preview, { key: "ArrowRight", altKey: true });
    await act(() => vi.advanceTimersByTimeAsync(5000));
  } finally {
    vi.useRealTimers();
  }

  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.getByText("Current work")).toBeVisible();
  expect(screen.queryByRole("button", { name: "Current work: Edit text, Next week" })).toBeNull();
  // The marker is cleared, so the row is writable again: the icon offers the
  // quick Done beside the all-statuses menu.
  expect(
    screen.getByRole("button", {
      name: "Mark done: Current work",
    }),
  ).toBeVisible();
  expect(success.mock.calls.some(([message]) => message === "Already planned for next week")).toBe(
    true,
  );
  expect(saveDraft).toHaveBeenCalledOnce();
  const saved = (
    saveDraft.mock.calls[0]?.[0] as {
      readonly items: { readonly text: string; readonly type: string }[];
    }
  ).items.find((item) => item.text === "Current work");
  expect(saved).toMatchObject({
    type: "current",
    workflowStatus: "in_progress",
    nextStepText: "Legacy next-week plan",
    carriedOver: false,
  });
});

it.each(["menu", "keyboard"])(
  "says a confirmed record is already planned, asked by %s",
  async (way) => {
    const saveDraft = echoSaveDraft();
    const info = vi.spyOn(toast, "info");
    const error = vi.spyOn(toast, "error");
    const user = userEvent.setup();
    render(
      <Wrapper legacyNextText="Legacy next-week plan" saveDraft={saveDraft}>
        <LeadForm reportId={REPORT_ID} mode="overview" />
      </Wrapper>,
    );
    if (way === "menu") await user.click(await openMoveMenu("Current work", "next week"));
    else fireEvent.keyDown(await itemPreview("Current work"), { key: "ArrowRight", altKey: true });

    await waitFor(() => {
      expect(info).toHaveBeenCalledWith("Already planned for next week");
    });
    expect(error).not.toHaveBeenCalled();
    expect(saveDraft).not.toHaveBeenCalled();
  },
);
