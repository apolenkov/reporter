// @vitest-environment jsdom

import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { REPORT_ROW_GRID } from "../../product/accordion-header";
import { REPORT_CARD_CLASS } from "../../report-page/product-list-card";
import { WeeklyReportSkeleton } from "./weekly-report-skeleton";

function skeletonCount(element: HTMLElement): number {
  return element.querySelectorAll('[data-slot="skeleton"]').length;
}

describe("WeeklyReportSkeleton", () => {
  it.each([
    [
      "head",
      "form",
      [
        "weekly-report-header",
        "report-context-toolbar",
        "report-overview-band",
        "report-body-continuation",
      ],
    ],
    [
      "viewer",
      "form",
      [
        "weekly-report-header",
        "report-context-toolbar",
        "report-overview-band",
        "report-body-continuation",
        undefined,
      ],
    ],
    ["head", "slides", ["weekly-report-header", "report-context-toolbar", "status-slide-deck"]],
    ["viewer", "slides", ["weekly-report-header", "report-context-toolbar", "status-slide-deck"]],
  ] as const)("keeps one loading shell for %s in %s mode", (audience, mode, keys) => {
    render(<WeeklyReportSkeleton audience={audience} mode={mode} />);

    const root = screen.getByRole("status", { name: "Loading summary report" });
    expect(screen.getAllByRole("status")).toHaveLength(1);
    expect(root).toHaveAttribute("aria-busy", "true");
    expect(root).toHaveAttribute("data-layout-key", "report-page");
    expect(root).toHaveAttribute("data-layout-stability", "position-width");
    expect(root).toHaveClass("app-page-stack");
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByRole("heading", { level: 1, name: "Summary report" })).toBeInTheDocument();
    expect(Array.from(root.children, (child) => (child as HTMLElement).dataset.layoutKey)).toEqual(
      keys,
    );
  });

  it("follows the loaded form surface order", () => {
    render(<WeeklyReportSkeleton mode="form" />);

    const root = screen.getByTestId("weekly-report-skeleton");
    expect(Array.from(root.children, (child) => (child as HTMLElement).dataset.testid)).toEqual([
      "weekly-skeleton-header",
      "weekly-skeleton-context-toolbar",
      "weekly-skeleton-overview",
      "weekly-skeleton-body-continuation",
    ]);
    expect(screen.getByTestId("weekly-skeleton-body-continuation")).toHaveClass("min-h-px");
    expect(screen.getByTestId("weekly-skeleton-overview-grid").children).toHaveLength(15);
  });

  it("uses the slide deck topology for a slides route", () => {
    render(<WeeklyReportSkeleton mode="slides" />);

    expect(screen.getByTestId("slide-skeleton-strip")).toBeVisible();
    expect(screen.getByTestId("slide-skeleton-article")).toBeVisible();
    expect(screen.queryByTestId("slide-skeleton-fullscreen")).not.toBeInTheDocument();
    expect(screen.queryByTestId("weekly-skeleton-overview")).not.toBeInTheDocument();
    expect(screen.queryByTestId("weekly-skeleton-context-toolbar")).not.toBeInTheDocument();
  });

  it("reserves the loaded slides header and tabs line under their layout keys", () => {
    render(<WeeklyReportSkeleton audience="viewer" mode="slides" />);

    const root = screen.getByTestId("weekly-report-skeleton");
    expect(root).toHaveAttribute("data-layout-key", "report-page");
    const keys = ["weekly-report-header", "report-context-toolbar", "status-slide-deck"];
    expect(root.children).toHaveLength(keys.length);
    const tabs = screen.getByTestId("weekly-skeleton-view-tabs");
    expect(tabs).toHaveClass("gap-y-2");
    expect(tabs.lastElementChild).toHaveClass("gap-y-2");
    for (const [index, key] of keys.entries()) {
      expect(root.children[index]).toHaveAttribute("data-layout-key", key);
    }
    for (const child of [...root.children].slice(0, 2)) {
      expect(child).toHaveAttribute("data-layout-stability", "position-size");
    }
    expect(screen.getByRole("heading", { level: 1, name: "Summary report" })).toBeInTheDocument();
  });

  it("reserves the loaded status lines on both report and slides headers", () => {
    const { rerender } = render(<WeeklyReportSkeleton mode="form" />);

    expect(skeletonCount(screen.getByTestId("weekly-skeleton-status"))).toBe(2);

    rerender(<WeeklyReportSkeleton mode="slides" />);
    expect(skeletonCount(screen.getByTestId("weekly-skeleton-status"))).toBe(2);

    rerender(<WeeklyReportSkeleton audience="viewer" mode="slides" />);
    expect(skeletonCount(screen.getByTestId("weekly-skeleton-status"))).toBe(1);
  });

  it("matches the loaded header order and compact arrows", () => {
    render(<WeeklyReportSkeleton audience="head" mode="form" />);

    const header = screen.getByTestId("weekly-skeleton-header");
    expect(header).toHaveClass("flex", "flex-wrap", "items-center", "gap-x-3", "gap-y-2");
    const arrows = screen.getByTestId("weekly-skeleton-period-navigation");
    expect(arrows).toHaveClass("flex", "shrink-0", "items-center");
    const arrowSkeletons = Array.from(arrows.querySelectorAll('[data-slot="skeleton"]'));
    expect(arrowSkeletons).toHaveLength(2);
    for (const arrow of arrowSkeletons) {
      expect(arrow).toHaveClass("size-[var(--touch-target-min)]");
    }
    expect(screen.getByTestId("weekly-skeleton-document-actions")).toHaveClass(
      "gap-2",
      "max-sm:grid",
      "max-sm:grid-cols-[repeat(auto-fit,minmax(min(100%,8rem),1fr))]",
    );
  });

  it("reserves the audience-specific primary document action", () => {
    const { rerender } = render(<WeeklyReportSkeleton audience="head" mode="form" />);
    const headAction = screen
      .getByTestId("weekly-skeleton-document-actions")
      .querySelector('[data-slot="skeleton"]');
    expect(
      screen
        .getByTestId("weekly-skeleton-document-actions")
        .querySelectorAll('[data-slot="skeleton"]'),
    ).toHaveLength(1);
    expect(headAction).toHaveClass("h-[var(--toolbar-control-h)]", "sm:w-36");

    rerender(<WeeklyReportSkeleton audience="viewer" mode="slides" />);
    const viewerAction = screen
      .getByTestId("weekly-skeleton-document-actions")
      .querySelector('[data-slot="skeleton"]');
    expect(
      screen
        .getByTestId("weekly-skeleton-document-actions")
        .querySelectorAll('[data-slot="skeleton"]'),
    ).toHaveLength(1);
    expect(viewerAction).toHaveClass("sm:w-28", "lg:w-8");
  });

  it("reserves the viewer acknowledge row after the report body continuation", () => {
    render(<WeeklyReportSkeleton audience="viewer" mode="form" />);

    const root = screen.getByTestId("weekly-report-skeleton");
    const acknowledge = screen.getByTestId("weekly-skeleton-acknowledge");
    const continuation = screen.getByTestId("weekly-skeleton-body-continuation");

    expect(continuation.nextElementSibling).toBe(acknowledge);
    expect(root.lastElementChild).toBe(acknowledge);
    for (const control of acknowledge.querySelectorAll('[data-slot="skeleton"]')) {
      expect(control).toHaveClass("max-md:h-[var(--touch-target-min)]");
    }
  });

  it("reserves the loaded product list card and row geometry", () => {
    render(<WeeklyReportSkeleton audience="viewer" mode="form" />);

    const overview = screen.getByTestId("weekly-skeleton-overview");
    expect(overview).toHaveClass(...REPORT_CARD_CLASS.split(" "));
    expect(overview).not.toHaveClass("card-surface", "mt-4");
    expect(overview).toHaveAttribute("data-layout-key", "report-overview-band");
    expect(screen.getByTestId("weekly-skeleton-body-continuation")).toHaveAttribute(
      "data-layout-key",
      "report-body-continuation",
    );
    expect(screen.getByTestId("weekly-skeleton-body-continuation")).toHaveAttribute(
      "data-layout-stability",
      "position-width",
    );
    const rows = screen.getByTestId("weekly-skeleton-overview-grid").children;
    expect(rows).toHaveLength(15);
    for (const row of Array.from(rows)) {
      const grid = row.firstElementChild;
      expect(grid).toHaveClass(...REPORT_ROW_GRID.split(" "));
      expect(grid).toHaveClass("py-2.5", "max-md:min-h-[var(--touch-target-min)]");
      expect(row.querySelector('[class*="size-[var(--touch-target-min)]"]')).not.toBeNull();
    }
  });

  it("keeps one loading status when the slide skeleton is composed", () => {
    render(<WeeklyReportSkeleton mode="slides" />);

    expect(screen.getAllByRole("status")).toHaveLength(1);
  });

  it("keeps the report tabs geometry and layout keys", () => {
    const { rerender } = render(<WeeklyReportSkeleton audience="head" />);

    const tabs = screen.getByTestId("weekly-skeleton-context-toolbar");
    expect(tabs).toHaveClass(
      "flex",
      "flex-wrap",
      "items-center",
      "justify-between",
      "gap-x-6",
      "gap-y-2",
      "border-b",
    );
    expect(screen.getByTestId("weekly-report-skeleton")).toHaveAttribute(
      "data-layout-key",
      "report-page",
    );
    expect(screen.getByTestId("weekly-skeleton-header")).toHaveAttribute(
      "data-layout-key",
      "weekly-report-header",
    );
    expect(tabs).toHaveAttribute("data-layout-key", "report-context-toolbar");
    expect(skeletonCount(tabs)).toBe(4);

    rerender(<WeeklyReportSkeleton audience="viewer" />);
    expect(skeletonCount(screen.getByTestId("weekly-skeleton-context-toolbar"))).toBe(2);
  });

  it("exposes the loading status contract", () => {
    render(<WeeklyReportSkeleton />);

    expect(screen.getByRole("heading", { level: 1, name: "Summary report" })).toBeInTheDocument();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    const root = screen.getByRole("status", {
      name: "Loading summary report",
    });
    expect(root).toHaveAttribute("aria-busy", "true");
    expect(root).toHaveAttribute("data-testid", "weekly-report-skeleton");
  });
});
