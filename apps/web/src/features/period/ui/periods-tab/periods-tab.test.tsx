import { act, screen, waitFor, within } from "@testing-library/react";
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
  archivedRow,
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

  it("renders Active rows with state badges and progress", async () => {
    renderTab();

    await waitFor(() => {
      expect(screen.getByTestId(`periods-active-row-${openRow.id}`)).toBeInTheDocument();
    });
    expect(screen.getByTestId(`periods-active-row-${publishedFresh.id}`)).toBeInTheDocument();

    // Progress badge on a fully-submitted row shows 6/6 with success tone.
    const progress = screen.getByTestId(`periods-row-${publishedFresh.id}-progress`);
    expect(progress).toHaveTextContent("6/6");
    expect(progress).toHaveAttribute("data-progress-tone", "success");

    // The state badges are scoped per row — assert the published row's
    // state cell carries the 'published' badge.
    const publishedRow = screen.getByTestId(`periods-active-row-${publishedFresh.id}`);
    expect(publishedRow).toHaveAttribute("data-period-state", "published");
  });

  it("keeps the Add period button a 44px touch target on tablets", async () => {
    renderTab();

    const button = await screen.findByTestId("periods-new-button");
    expect(button).toHaveClass("min-h-9", "max-lg:min-h-(--touch-target-min)");
  });

  it("archive section is collapsed by default and does not render archive rows", async () => {
    renderTab();

    await waitFor(() => {
      expect(screen.getByTestId(`periods-active-row-${openRow.id}`)).toBeInTheDocument();
    });

    // Body hidden + no archive row rendered. The TanStack Query
    // `enabled: false` flag prevents the queryFn from running even
    // though the queryOptions object is constructed during render.
    expect(screen.queryByTestId("periods-archive-body")).not.toBeInTheDocument();
    expect(screen.queryByTestId(`periods-archive-row-${archivedRow.id}`)).not.toBeInTheDocument();
  });

  it("expands the archive section on toggle click and fires the archive query", async () => {
    const user = userEvent.setup();
    renderTab();

    await user.click(screen.getByTestId("periods-archive-toggle"));
    await waitFor(() => {
      expect(screen.getByTestId(`periods-archive-row-${archivedRow.id}`)).toBeInTheDocument();
    });
  });

  it("loads the next archive page on request (C0455)", async () => {
    const user = userEvent.setup();
    const older = makeRow({
      id: "11111111-1111-4111-8111-1111111111a5",
      periodStart: new Date("2026-03-02T00:00:00Z"),
      periodEnd: new Date("2026-03-08T23:59:59Z"),
      periodState: "archived",
      periodStatus: "published",
      archived: true,
    });
    const cursor = { periodStart: archivedRow.periodStart, id: archivedRow.id };
    const archivePages = vi.fn((input: { cursor?: unknown }) =>
      input.cursor === undefined
        ? { periods: [archivedRow], nextCursor: cursor }
        : { periods: [older], nextCursor: null },
    );
    renderTab({ archivePages });

    await user.click(screen.getByTestId("periods-archive-toggle"));
    await screen.findByTestId(`periods-archive-row-${archivedRow.id}`);
    expect(screen.queryByTestId(`periods-archive-row-${older.id}`)).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Load more" }));

    await screen.findByTestId(`periods-archive-row-${older.id}`);
    expect(archivePages).toHaveBeenLastCalledWith(
      expect.objectContaining({ bucket: "archive", cursor }),
    );
    expect(screen.getByTestId(`periods-archive-row-${archivedRow.id}`)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Load more" })).not.toBeInTheDocument();
  });

  it("withholds the archive count while another archive page remains", async () => {
    const user = userEvent.setup();
    const older = makeRow({
      id: "11111111-1111-4111-8111-1111111111a5",
      periodStart: new Date("2026-03-02T00:00:00Z"),
      periodEnd: new Date("2026-03-08T23:59:59Z"),
      periodState: "archived",
      periodStatus: "published",
      archived: true,
    });
    const cursor = { periodStart: archivedRow.periodStart, id: archivedRow.id };
    const archivePages = vi.fn((input: { cursor?: unknown }) =>
      input.cursor === undefined
        ? { periods: [archivedRow], nextCursor: cursor }
        : { periods: [older], nextCursor: null },
    );
    renderTab({ archivePages });

    await user.click(screen.getByTestId("periods-archive-toggle"));
    await screen.findByTestId(`periods-archive-row-${archivedRow.id}`);
    expect(screen.queryByText("1 archived")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Load more" }));
    await screen.findByTestId(`periods-archive-row-${older.id}`);
    expect(screen.getByText("2 archived")).toBeInTheDocument();
  });

  it("keeps loaded archive rows when the next page fails (C0455)", async () => {
    const user = userEvent.setup();
    const cursor = { periodStart: archivedRow.periodStart, id: archivedRow.id };
    renderTab({
      archivePages: (input) => {
        if (input.cursor === undefined) {
          return { periods: [archivedRow], nextCursor: cursor };
        }
        throw new Error("page unavailable");
      },
    });

    await user.click(screen.getByTestId("periods-archive-toggle"));
    await screen.findByTestId(`periods-archive-row-${archivedRow.id}`);
    await user.click(screen.getByRole("button", { name: "Load more" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Failed to load more archived periods.",
    );
    expect(screen.getByTestId(`periods-archive-row-${archivedRow.id}`)).toBeInTheDocument();
  });

  it("does not show the next-page banner when a background refetch fails", async () => {
    const user = userEvent.setup();
    const archivePages = vi.fn(() => {
      if (archivePages.mock.calls.length > 1) {
        throw new Error("background refetch failed");
      }
      return { periods: [archivedRow], nextCursor: null };
    });
    const { qc, trpc } = renderTab({ archivePages });

    await user.click(screen.getByTestId("periods-archive-toggle"));
    await screen.findByTestId(`periods-archive-row-${archivedRow.id}`);

    // The archive mutation invalidates the period list; this follow-up refetch
    // fails in the background, but it is not a failed next-page load.
    await user.click(screen.getByTestId(`action-menu-trigger-${publishedFresh.id}`));
    await user.click(await screen.findByTestId(`action-archive-${publishedFresh.id}`));
    await user.click(screen.getByRole("button", { name: "Archive" }));
    await waitFor(() => {
      expect(
        qc.getQueryState(trpc.admin.listPeriodsByState.infiniteQueryKey({ bucket: "archive" }))
          ?.status,
      ).toBe("error");
    });
    // Let the error-driven rerender flush before asserting on the DOM.
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(screen.queryByText("Failed to load more archived periods.")).not.toBeInTheDocument();
    expect(screen.queryByText("Archive could not be loaded.")).not.toBeInTheDocument();
    expect(screen.getByTestId(`periods-archive-row-${archivedRow.id}`)).toBeInTheDocument();
  });

  it("filters archive rows by the search query", async () => {
    const user = userEvent.setup();
    const archiveOnly = makeRow({
      id: "11111111-1111-4111-8111-111111111188",
      periodStart: new Date("2026-01-05T00:00:00Z"),
      periodEnd: new Date("2026-01-11T23:59:59Z"),
      periodState: "archived",
      periodStatus: "published",
      archived: true,
      weekLabel: "Q1 kickoff",
    });
    renderTab({ archive: [archivedRow, archiveOnly] });

    await user.click(screen.getByTestId("periods-archive-toggle"));
    await waitFor(() => {
      expect(screen.getByTestId(`periods-archive-row-${archiveOnly.id}`)).toBeInTheDocument();
    });

    await user.type(screen.getByTestId("periods-search"), "Q1 kickoff");

    await waitFor(() => {
      expect(screen.queryByTestId(`periods-archive-row-${archivedRow.id}`)).not.toBeInTheDocument();
    });
    expect(screen.getByTestId(`periods-archive-row-${archiveOnly.id}`)).toBeInTheDocument();
    expect(screen.getByText("No active periods match the search.")).toBeVisible();
    expect(screen.getByText("0 active")).toBeVisible();
  });

  it("surfaces an active-periods query failure instead of rendering an empty list", async () => {
    renderTab({ activeError: true });

    await waitFor(() => {
      expect(screen.getByTestId("periods-active-error")).toBeInTheDocument();
    });
    expect(screen.queryByText("0 active")).not.toBeInTheDocument();
    expect(screen.queryByTestId("periods-active-empty")).not.toBeInTheDocument();
    expect(screen.queryByTestId(`periods-active-row-${openRow.id}`)).not.toBeInTheDocument();
  });

  it("keeps loaded active periods with a stale notice and retries a failed refresh", async () => {
    const user = userEvent.setup();
    let reads = 0;
    const { qc, trpc } = renderTab({
      activeQuery: () => {
        reads += 1;
        if (reads === 1) return { periods: [openRow], nextCursor: null };
        throw new Error("refresh failed");
      },
    });
    await screen.findByTestId(`periods-active-row-${openRow.id}`);

    await act(async () => {
      await qc.invalidateQueries(trpc.admin.listPeriodsByState.pathFilter());
    });

    expect(screen.getByTestId(`periods-active-row-${openRow.id}`)).toBeInTheDocument();
    expect(screen.queryByTestId("periods-active-error")).not.toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    const notice = await screen.findByTestId("stale-data-notice");
    expect(within(notice).getByRole("status")).toHaveTextContent(/\d{1,2}:\d{2}/u);
    const beforeRetry = reads;
    await user.click(within(notice).getByRole("button", { name: "Retry" }));
    await waitFor(() => {
      expect(reads).toBeGreaterThan(beforeRetry);
    });
  });

  // Lifecycle actions: a labeled state button, Edit, and a menu for the rest.

  it("inline icons: published-fresh row shows Edit + Reopen + Archive", async () => {
    const user = userEvent.setup();
    renderTab();

    await waitFor(() => {
      expect(screen.getByTestId(`action-edit-${publishedFresh.id}`)).toBeInTheDocument();
    });
    expect(screen.getByTestId(`action-reopen-${publishedFresh.id}`)).toBeInTheDocument();
    await user.click(screen.getByTestId(`action-menu-trigger-${publishedFresh.id}`));
    expect(await screen.findByTestId(`action-archive-${publishedFresh.id}`)).toBeInTheDocument();
  });

  it("inline icons: published-stale (canReopen=false) hides Reopen, keeps Edit + Archive", async () => {
    const user = userEvent.setup();
    renderTab();

    await waitFor(() => {
      expect(screen.getByTestId(`action-edit-${publishedStale.id}`)).toBeInTheDocument();
    });
    expect(screen.queryByTestId(`action-reopen-${publishedStale.id}`)).not.toBeInTheDocument();
    await user.click(screen.getByTestId(`action-menu-trigger-${publishedStale.id}`));
    expect(await screen.findByTestId(`action-archive-${publishedStale.id}`)).toBeInTheDocument();
  });

  it("inline icons: open row exposes Edit + Publish (no Archive when canArchive=false)", async () => {
    renderTab();

    await waitFor(() => {
      expect(screen.getByTestId(`action-edit-${openRow.id}`)).toBeInTheDocument();
    });
    expect(screen.getByTestId(`action-icons-${openRow.id}`)).toHaveClass(
      "max-md:[&_button[data-size=sm]]:px-2",
    );
    expect(screen.getByTestId(`action-publish-${openRow.id}`).parentElement).toHaveClass("gap-2");
    expect(screen.getByTestId(`action-publish-${openRow.id}`)).toBeInTheDocument();
    expect(screen.queryByTestId(`action-reopen-${openRow.id}`)).not.toBeInTheDocument();
    expect(screen.queryByTestId(`action-archive-${openRow.id}`)).not.toBeInTheDocument();
  });

  it("inline icons: archived row exposes Edit + Unarchive only", async () => {
    const user = userEvent.setup();
    renderTab();

    await user.click(screen.getByTestId("periods-archive-toggle"));
    await waitFor(() => {
      expect(screen.getByTestId(`action-edit-${archivedRow.id}`)).toBeInTheDocument();
    });
    expect(screen.getByTestId(`action-unarchive-${archivedRow.id}`)).toBeInTheDocument();
    expect(screen.queryByTestId(`action-archive-${archivedRow.id}`)).not.toBeInTheDocument();
    expect(screen.queryByTestId(`action-reopen-${archivedRow.id}`)).not.toBeInTheDocument();
    expect(screen.queryByTestId(`action-delete-${archivedRow.id}`)).not.toBeInTheDocument();
    expect(screen.queryByTestId(`action-menu-trigger-${archivedRow.id}`)).not.toBeInTheDocument();
  });

  it("reopened rows do not offer delete despite periodState=open", async () => {
    const reopenedRow = makeRow({
      id: "11111111-1111-4111-8111-111111111177",
      periodState: "open",
      periodStatus: "reopened",
    });
    renderTab({ active: [reopenedRow] });

    expect(await screen.findByTestId(`action-edit-${reopenedRow.id}`)).toBeInTheDocument();
    expect(screen.queryByTestId(`action-delete-${reopenedRow.id}`)).not.toBeInTheDocument();
  });

  it("archived open-draft rows do not offer delete", async () => {
    const user = userEvent.setup();
    // deleteReport rejects every archived row; the affordance must not
    // offer a delete the server will refuse.
    const archivedDraft = makeRow({
      id: "11111111-1111-4111-8111-111111111166",
      periodState: "archived",
      periodStatus: "open",
      archived: true,
    });
    renderTab({ archive: [archivedDraft] });

    await user.click(screen.getByTestId("periods-archive-toggle"));
    expect(await screen.findByTestId(`action-unarchive-${archivedDraft.id}`)).toBeInTheDocument();
    expect(screen.queryByTestId(`action-delete-${archivedDraft.id}`)).not.toBeInTheDocument();
  });

  it("requires confirmation and cancels publish without side effects", async () => {
    const user = userEvent.setup();
    const { captured } = renderTab();
    const publishEntry = expectDefined(captured["period.publish"]);

    await user.click(await screen.findByTestId(`action-publish-${openRow.id}`));

    expect(screen.getByRole("alertdialog", { name: "Publish report?" })).toBeInTheDocument();
    expect(publishEntry.mutationFn).not.toHaveBeenCalled();
    // Same neutral wording as the head publish dialog: no reversibility claim.
    const dialogText = screen.getByRole("alertdialog").textContent;
    expect(dialogText).toContain("Reporters can no longer edit this period.");
    expect(dialogText).not.toContain("reopened");

    await user.click(screen.getByRole("button", { name: "Cancel" }));

    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(publishEntry.mutationFn).not.toHaveBeenCalled();
  });

  it("confirms publish exactly once and blocks duplicate confirmation while pending", async () => {
    const user = userEvent.setup();
    const { captured } = renderTab();
    const publishEntry = expectDefined(captured["period.publish"]);
    const pending = Promise.withResolvers<{ success: true }>();
    publishEntry.mutationFn.mockReturnValueOnce(pending.promise);

    await user.click(await screen.findByTestId(`action-publish-${openRow.id}`));
    await user.click(await screen.findByRole("button", { name: "Publish anyway" }));

    await user.click(screen.getByRole("button", { name: "Publishing…" }));
    expect(publishEntry.mutationFn).toHaveBeenCalledTimes(1);
    expect(publishEntry.mutationFn.mock.calls[0]?.[0]).toEqual({
      reportId: openRow.id,
    });
    pending.resolve({ success: true });
    await waitFor(() => {
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    });
  });

  it("requires confirmation and cancels reopen without side effects", async () => {
    const user = userEvent.setup();
    const { captured } = renderTab();
    const trigger = await screen.findByTestId(`action-reopen-${publishedFresh.id}`);
    const reopenEntry = expectDefined(captured["period.reopen"]);

    await user.click(trigger);

    const dialog = screen.getByRole("alertdialog", {
      name: "Reopen this period?",
    });
    expect(dialog).toHaveTextContent(
      "Previous submissions will not be restored: sections will need to be submitted again.",
    );
    expect(reopenEntry.mutationFn).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus();

    await user.click(screen.getByRole("button", { name: "Cancel" }));

    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(reopenEntry.mutationFn).not.toHaveBeenCalled();
    await waitFor(() => {
      expect(trigger).toHaveFocus();
    });
  });

  it("confirms reopen exactly once with the selected report identity", async () => {
    const user = userEvent.setup();
    const { captured } = renderTab();
    const reopenEntry = expectDefined(captured["period.reopen"]);

    await user.click(await screen.findByTestId(`action-reopen-${publishedFresh.id}`));
    await user.click(screen.getByRole("button", { name: "Reopen period" }));

    await waitFor(() => {
      expect(reopenEntry.mutationFn).toHaveBeenCalledTimes(1);
    });
    expect(reopenEntry.mutationFn.mock.calls[0]?.[0]).toEqual({
      reportId: publishedFresh.id,
    });
    await waitFor(() => {
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    });
  });

  it("guards a pending reopen from dismissal and duplicate confirmation", async () => {
    const user = userEvent.setup();
    const { captured } = renderTab();
    const reopenEntry = expectDefined(captured["period.reopen"]);
    const pending = Promise.withResolvers<{ success: true }>();
    reopenEntry.mutationFn.mockReturnValueOnce(pending.promise);

    await user.click(await screen.findByTestId(`action-reopen-${publishedFresh.id}`));
    await user.click(screen.getByRole("button", { name: "Reopen period" }));

    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Reopening…" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Reopening…" }));
    await user.keyboard("{Escape}");
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    expect(reopenEntry.mutationFn).toHaveBeenCalledTimes(1);
    pending.resolve({ success: true });
    await waitFor(() => {
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    });
  });
});
