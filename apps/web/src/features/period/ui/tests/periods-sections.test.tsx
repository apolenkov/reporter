// @vitest-environment jsdom

import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { PeriodListItem } from "@weeklyreport/shared";
import { describe, expect, it, vi } from "vitest";

import { OpenSetupStepContext } from "../../../../shared/hooks/query/use-open-setup-step";
import { PeriodsActiveSection } from "../periods-action-icon-row/periods-active-section";
import { PeriodsArchiveSection } from "../periods-action-icon-row/periods-archive-section";

const row: PeriodListItem = {
  id: "11111111-1111-4111-8111-111111111111",
  periodStart: new Date("2026-05-04T00:00:00Z"),
  periodEnd: new Date("2026-05-10T23:59:59Z"),
  deadline: new Date("2026-05-09T18:00:00Z"),
  publishedAt: null,
  periodState: "open",
  periodStatus: "open",
  archived: false,
  autoPublished: false,
  autoArchived: false,
  submittedCount: 3,
  totalCount: 6,
  canReopen: false,
  canArchive: false,
};

const rowActions = {
  timeZone: "Europe/Moscow",
  onPublish: () => undefined,
  onReopen: () => undefined,
  onArchive: () => undefined,
  onUnarchive: () => undefined,
  onDelete: () => undefined,
  onEdit: () => undefined,
};

describe("PeriodsActiveSection loading semantics", () => {
  it("exposes a busy loading status only while the active query loads", () => {
    render(<PeriodsActiveSection isLoading={true} isError={false} rows={[]} {...rowActions} />);

    const status = screen.getByRole("status", {
      name: "Loading active periods",
    });
    expect(status).toHaveAttribute("aria-busy", "true");
    expect(status).toHaveAttribute("data-testid", "periods-active-loading");
    expect(within(status).getByTestId("skeleton-table-grid")).toBeInTheDocument();
  });

  it("shows the shared error block and retries the active query", async () => {
    const onRetry = vi.fn();
    render(
      <PeriodsActiveSection
        isLoading={false}
        isError={true}
        rows={[]}
        onRetry={onRetry}
        {...rowActions}
      />,
    );

    expect(screen.getByRole("alert")).toHaveTextContent("Active periods could not be loaded.");
    await userEvent.setup().click(screen.getByRole("button", { name: "Retry" }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it.each([
    ["error", true, []],
    ["empty", false, []],
    ["ready", false, [row]],
    // Table-driven case: the callback arguments follow the case-tuple positions.
  ] as const)("keeps the active %s surface eligible for readiness", (_state, isError, rows) => {
    render(
      <PeriodsActiveSection isLoading={false} isError={isError} rows={rows} {...rowActions} />,
    );

    expect(document.querySelector('[aria-busy="true"]')).toBeNull();
  });
});

describe("PeriodsActiveSection without periods", () => {
  it("adds the first period from the empty list", async () => {
    const onAdd = vi.fn();
    render(
      <PeriodsActiveSection
        isLoading={false}
        isError={false}
        rows={[]}
        onAdd={onAdd}
        {...rowActions}
      />,
    );

    const empty = screen.getByTestId("periods-active-empty");
    await userEvent.setup().click(within(empty).getByRole("button", { name: "Add period" }));
    expect(onAdd).toHaveBeenCalledOnce();
  });
});

describe("PeriodsActiveSection during the first launch", () => {
  function renderAt(open: "products" | null) {
    render(
      <OpenSetupStepContext value={open}>
        <PeriodsActiveSection
          isLoading={false}
          isError={false}
          rows={[]}
          onAdd={() => undefined}
          {...rowActions}
        />
      </OpenSetupStepContext>,
    );
    return within(screen.getByTestId("periods-active-empty"));
  }

  it("leads to the products step before the first period", () => {
    const empty = renderAt("products");

    expect(empty.getByRole("link")).toHaveAttribute("href", "/admin?tab=products");
    expect(empty.queryByRole("button")).toBeNull();
  });

  it("offers nothing while the open step is unknown", () => {
    const empty = renderAt(null);

    expect(empty.queryByRole("link")).toBeNull();
    expect(empty.queryByRole("button")).toBeNull();
  });
});

describe("PeriodsArchiveSection loading semantics", () => {
  it("exposes a busy loading status only while the expanded archive loads", () => {
    render(
      <PeriodsArchiveSection
        expanded={true}
        onToggle={() => undefined}
        isLoading={true}
        isError={false}
        rows={[]}
        {...rowActions}
      />,
    );

    const status = screen.getByRole("status", {
      name: "Loading archived periods",
    });
    expect(status).toHaveAttribute("aria-busy", "true");
    expect(status).toHaveAttribute("data-testid", "periods-archive-loading");
    expect(within(status).getByTestId("skeleton-table-grid")).toBeInTheDocument();
  });

  it("shows the shared error block and retries the first archive read", async () => {
    const onRetry = vi.fn();
    render(
      <PeriodsArchiveSection
        expanded={true}
        onToggle={() => undefined}
        isLoading={false}
        isError={true}
        rows={[]}
        onRetry={onRetry}
        {...rowActions}
      />,
    );

    expect(screen.getByRole("alert")).toHaveTextContent("Archive could not be loaded.");
    await userEvent.setup().click(screen.getByRole("button", { name: "Retry" }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it.each([
    ["error", true, []],
    ["empty", false, []],
    ["ready", false, [row]],
  ] as const)(
    "keeps the expanded archive %s surface eligible for readiness",
    // Table-driven case: the callback arguments follow the case-tuple positions.
    (_state, isError, rows) => {
      render(
        <PeriodsArchiveSection
          expanded={true}
          onToggle={() => undefined}
          isLoading={false}
          isError={isError}
          rows={rows}
          {...rowActions}
        />,
      );

      expect(document.querySelector('[aria-busy="true"]')).toBeNull();
    },
  );

  it("shows the next-page banner only when the next page fetch failed", () => {
    render(
      <PeriodsArchiveSection
        expanded={true}
        onToggle={() => undefined}
        isLoading={false}
        isError={true}
        rows={[row]}
        paging={{
          hasLoadedRows: true,
          hasNextPage: true,
          isFetchingNextPage: false,
          isFetchNextPageError: true,
          onLoadMore: () => undefined,
        }}
        {...rowActions}
      />,
    );

    expect(screen.getByText("Failed to load more archived periods.")).toBeInTheDocument();
  });

  it("keeps a loaded archive quiet when a background refetch fails", () => {
    render(
      <PeriodsArchiveSection
        expanded={true}
        onToggle={() => undefined}
        isLoading={false}
        isError={true}
        rows={[row]}
        paging={{
          hasLoadedRows: true,
          hasNextPage: false,
          isFetchingNextPage: false,
          isFetchNextPageError: false,
          onLoadMore: () => undefined,
        }}
        {...rowActions}
      />,
    );

    expect(screen.queryByText("Failed to load more archived periods.")).not.toBeInTheDocument();
    expect(screen.queryByText("Archive could not be loaded.")).not.toBeInTheDocument();
    expect(screen.getByTestId(`periods-archive-row-${row.id}`)).toBeVisible();
  });
});
