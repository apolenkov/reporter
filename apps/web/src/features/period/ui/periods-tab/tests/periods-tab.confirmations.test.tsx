import { onlineManager } from "@tanstack/react-query";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

import { expectDefined } from "../../../../../test-utils/expect-defined.js";
import { openReport, openRow, publishedFresh, renderTab } from "../periods-tab.test-harness";

describe("PeriodsTab: confirmations", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("archives a period only after confirmation", async () => {
    const { captured } = renderTab();
    const archive = expectDefined(captured["admin.archivePeriod"]);
    archive.mutationFn.mockResolvedValue({ success: true });

    await userEvent.click(await screen.findByTestId(`action-archive-${publishedFresh.id}`));

    const dialog = screen.getByRole("alertdialog");
    expect(archive.mutationFn).not.toHaveBeenCalled();
    await userEvent.click(within(dialog).getByRole("button", { name: "Archive" }));
    await waitFor(() => expect(archive.mutationFn).toHaveBeenCalledOnce());
    expect(archive.calls[0]).toEqual({ periodId: publishedFresh.id });
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
  });

  it("keeps a refused archive in its dialog and forgets the reason on the next open", async () => {
    const { captured } = renderTab();
    expectDefined(captured["admin.archivePeriod"]).mutationFn.mockRejectedValue(
      new Error("Period is not published"),
    );
    const trigger = await screen.findByTestId(`action-archive-${publishedFresh.id}`);
    await userEvent.click(trigger);
    await userEvent.click(screen.getByRole("button", { name: "Archive" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Period is not published");
    expect(screen.getByRole("button", { name: "Retry" })).toBeEnabled();
    expect(toast.error).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await userEvent.click(trigger);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Archive" })).toBeEnabled();
  });

  it("shows the admin the same readiness as the report page before publishing", async () => {
    renderTab();
    await userEvent.click(await screen.findByTestId(`action-publish-${openRow.id}`));

    const dialog = screen.getByRole("alertdialog", { name: "Publish & lock report?" });
    await waitFor(() => expect(dialog).toHaveTextContent("Submitted3 of 6"));
    expect(dialog).toHaveTextContent("Approved1 of 3");
    expect(dialog).toHaveTextContent("Reopen requests2");
  });

  it("does not publish from the counts of an earlier open while offline", async () => {
    onTestFinished(() => onlineManager.setOnline(true));
    renderTab();
    const trigger = await screen.findByTestId(`action-publish-${openRow.id}`);
    await userEvent.click(trigger);
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Publish anyway" })).toBeEnabled(),
    );
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));

    act(() => onlineManager.setOnline(false));
    await userEvent.click(trigger);

    expect(await screen.findByRole("alert")).toHaveTextContent("Readiness could not be loaded.");
    expect(screen.getByRole("button", { name: "Publish anyway" })).toBeDisabled();
  });

  it("does not publish from earlier counts while a failed load is repeated", async () => {
    let answer: "ready" | "error" | "never" = "ready";
    renderTab({
      report: () => {
        if (answer === "error") throw new Error("load failed");
        return answer === "never" ? new Promise(() => undefined) : openReport;
      },
    });
    const trigger = await screen.findByTestId(`action-publish-${openRow.id}`);
    await userEvent.click(trigger);
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Publish anyway" })).toBeEnabled(),
    );
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));

    answer = "error";
    await userEvent.click(trigger);
    const reload = await screen.findByRole("button", { name: "Load again" });
    answer = "never";
    await userEvent.click(reload);

    await waitFor(() => expect(reload).not.toBeInTheDocument());
    expect(screen.getByRole("button", { name: "Publish anyway" })).toBeDisabled();
  });

  it("does not publish without readiness and loads it again on request", async () => {
    let attempts = 0;
    renderTab({
      report: () => {
        attempts += 1;
        throw new Error("load failed");
      },
    });
    await userEvent.click(await screen.findByTestId(`action-publish-${openRow.id}`));

    expect(await screen.findByRole("alert")).toHaveTextContent("Readiness could not be loaded.");
    expect(screen.getByRole("button", { name: "Publish anyway" })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "Load again" }));
    await waitFor(() => expect(attempts).toBe(2));
  });
});
