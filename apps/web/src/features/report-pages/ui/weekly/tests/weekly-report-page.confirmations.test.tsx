import "@testing-library/jest-dom/vitest";

import { onlineManager } from "@tanstack/react-query";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";

const toastError = vi.fn();
vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: (...args: unknown[]): void => {
      toastError(...args);
    },
    info: vi.fn(),
  },
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/head/report",
}));

import { expectDefined } from "../../../../../test-utils/expect-defined.js";
import { renderWeeklyReportPage } from "../weekly-report-content/weekly-report-page-test-harness";
import { makeWeeklyReportData } from "./weekly-report-page-harness";

async function confirmPublish() {
  await userEvent.click(await screen.findByRole("button", { name: "Publish" }));
  const dialog = screen.getByRole("alertdialog");
  await userEvent.click(within(dialog).getByRole("button", { name: "Publish anyway" }));
}

describe("WeeklyReportPage: confirmations wait for the server", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.HTMLElement.prototype.scrollIntoView = vi.fn();
  });

  it("keeps the publish dialog open until the answer", async () => {
    const answer = Promise.withResolvers<unknown>();
    const { captured } = renderWeeklyReportPage(makeWeeklyReportData("open"));
    expectDefined(captured["period.publish"]).mutationFn.mockReturnValue(answer.promise);
    await confirmPublish();

    expect(
      within(screen.getByRole("alertdialog")).getByRole("button", { name: "Cancel" }),
    ).toBeDisabled();
    act(() => {
      answer.resolve(undefined);
    });
    await waitFor(() => {
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    });
  });

  it("shows a refusal inside the dialog and retries from it", async () => {
    const { captured } = renderWeeklyReportPage(makeWeeklyReportData("open"));
    const publish = expectDefined(captured["period.publish"]);
    publish.mutationFn.mockRejectedValueOnce(new Error("Forbidden")).mockResolvedValueOnce(null);
    await confirmPublish();

    const dialog = screen.getByRole("alertdialog");
    expect(await within(dialog).findByRole("alert", {}, { timeout: 1000 })).toHaveTextContent(
      "Failed to publish period",
    );
    expect(toastError).not.toHaveBeenCalled();
    await userEvent.click(within(dialog).getByRole("button", { name: "Retry" }));
    await waitFor(() => {
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    });
    expect(publish.mutationFn).toHaveBeenCalledTimes(2);
  });

  it("says that an offline publish waits for the connection", async () => {
    onTestFinished(() => {
      onlineManager.setOnline(true);
    });
    const { captured } = renderWeeklyReportPage(makeWeeklyReportData("open"));
    await screen.findByRole("button", { name: "Publish" });
    act(() => {
      onlineManager.setOnline(false);
    });
    await confirmPublish();

    const publish = expectDefined(captured["period.publish"]);
    publish.mutationFn.mockResolvedValue(null);
    expect(screen.getByRole("alertdialog")).toHaveTextContent(/no connection/i);
    expect(within(screen.getByRole("alertdialog")).getByRole("status")).toHaveTextContent(
      /can no longer be cancelled/i,
    );
    expect(publish.mutationFn).not.toHaveBeenCalled();

    act(() => {
      onlineManager.setOnline(true);
    });
    await waitFor(() => {
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    });
    expect(publish.mutationFn).toHaveBeenCalledOnce();
  });

  it("shows the approvals and return requests that the server counted", async () => {
    renderWeeklyReportPage({
      ...makeWeeklyReportData("open"),
      publicationReadiness: { approved: 1, reopenRequests: 1 },
    });
    await userEvent.click(await screen.findByRole("button", { name: "Publish" }));

    const dialog = screen.getByRole("alertdialog");
    expect(dialog).toHaveTextContent("Submitted4 of 6");
    expect(dialog).toHaveTextContent("Approved1 of 4");
    expect(dialog).toHaveTextContent("Reopen requests1");
  });

  it("archives the report only after confirmation", async () => {
    const { captured } = renderWeeklyReportPage(makeWeeklyReportData("published"));
    const archive = expectDefined(captured["archive.archiveReport"]);
    archive.mutationFn.mockResolvedValue(undefined);
    const trigger = await screen.findByRole("button", { name: "Archive this report" });
    await userEvent.click(trigger);
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(archive.mutationFn).not.toHaveBeenCalled();
    await waitFor(() => {
      expect(trigger).toHaveFocus();
    });

    await userEvent.click(trigger);
    const dialog = screen.getByRole("alertdialog");
    await userEvent.click(within(dialog).getByRole("button", { name: "Archive" }));
    await waitFor(() => {
      expect(archive.mutationFn).toHaveBeenCalledOnce();
    });
    await waitFor(() => {
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    });
  });
});
