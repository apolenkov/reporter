import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import type { ReportHealthPulse } from "../model/report-health-pulse";
import type { StatusOverviewModel } from "../model/status-overview";
import { StatusOverview } from "./status-overview";
import { addTo, model, overviewItem } from "./status-overview.fixtures";

describe("StatusOverview", () => {
  it("inspects health from pulse and unit name without writes or losing pending input, and returns focus", async () => {
    const user = userEvent.setup();
    const mutation = vi.fn();
    const health: ReportHealthPulse = {
      total: 1,
      blocked: 1,
      atRisk: 0,
      missing: 0,
      units: [
        {
          key: "activity:activity-1",
          name: "Incident duty",
          kind: "activity",
          status: "blocked",
          historical: false,
          stages: [],
          missingStages: [],
          risks: [
            {
              id: "risk",
              description: "Dependency unavailable",
              impact: "Release delayed",
              mitigation: "Use backup service",
              severity: "blocked",
              locations: [],
            },
          ],
        },
      ],
    };
    render(
      <>
        <input
          aria-label="Pending update"
          defaultValue="Keep my unfinished work"
        />
        <StatusOverview
          model={model}
          health={health}
          onAddItem={mutation}
          onEditItem={mutation}
          onResolvePlan={mutation}
          onRestorePlan={mutation}
        />
      </>,
    );
    await user.click(screen.getByText("Report health"));
    const pulseOpener = screen.getByRole("button", {
      name: "Inspect health for Incident duty",
    });
    await user.click(pulseOpener);
    const detail = screen.getByRole("region", {
      name: "Health details for Incident duty",
    });
    expect(detail).toHaveFocus();
    expect(within(detail).getByText("Dependency unavailable")).toBeVisible();
    expect(within(detail).getByText("Release delayed")).toBeVisible();
    expect(within(detail).getByText("Use backup service")).toBeVisible();
    expect(within(detail).queryByRole("textbox")).toBeNull();
    expect(screen.getByRole("textbox", { name: "Pending update" })).toHaveValue(
      "Keep my unfinished work",
    );
    await user.click(
      within(detail).getByRole("button", { name: "Close health details" }),
    );
    expect(pulseOpener).toHaveFocus();
    const nameOpener = screen.getByRole("button", {
      name: "Incident duty",
    });
    await user.click(nameOpener);
    expect(
      screen.getByRole("region", { name: "Health details for Incident duty" }),
    ).toHaveFocus();
    await user.keyboard("{Escape}");
    expect(nameOpener).toHaveFocus();
    expect(
      screen.queryByRole("region", {
        name: "Health details for Incident duty",
      }),
    ).toBeNull();
    expect(screen.getByRole("textbox", { name: "Pending update" })).toHaveValue(
      "Keep my unfinished work",
    );
    expect(mutation).not.toHaveBeenCalled();
  });

  it("renders an explicit empty state when the period has no reporting units", () => {
    render(<StatusOverview model={{ ...model, units: [] }} />);

    expect(
      screen.getByText("No reporting units are available for this period."),
    ).toBeVisible();
  });

  it("shows every item in the expanded unit and keeps empty cells accessible", () => {
    render(<StatusOverview model={model} />);
    for (const index of [1, 2, 3, 4, 5])
      expect(screen.getByText(`Work item ${index}`)).toBeVisible();
    const empty = screen.getAllByText("No entry in Last week")[0];
    expect(empty).toHaveClass("sr-only");
    expect(empty?.parentElement).toHaveTextContent(/^No entry in Last week$/);
    expect(screen.queryByRole("button", { name: /more$/ })).toBeNull();
  });

  it("uses a flat editable row and emits the explicit current-item target", async () => {
    const user = userEvent.setup();
    const onEditItem = vi.fn();
    render(<StatusOverview model={model} onEditItem={onEditItem} />);

    const text = screen.getByText("Work item 1");
    const preview = text.closest<HTMLElement>("[data-overview-item-preview]");
    if (!preview) throw new Error("Expected the item preview");
    expect(text.closest("li")).not.toHaveClass("rounded-[var(--radius-sm)]");
    expect(text.closest("button")).toHaveAccessibleName(
      "Edit text: Work item 1, This week",
    );

    await user.click(text);
    expect(onEditItem).toHaveBeenCalledWith({
      recordId: "item-1",
      source: "current",
    });
    onEditItem.mockClear();

    await user.click(
      within(preview).getByRole("button", {
        name: "Edit text: Work item 1, This week",
      }),
    );

    expect(onEditItem).toHaveBeenCalledWith({
      recordId: "item-1",
      source: "current",
    });
  });

  it("keeps the three-week lineage visible above the exact linked editor", () => {
    const unit = model.units[0];
    if (!unit) throw new Error("Expected one overview unit");
    const item = (
      source: "previous" | "current" | "next",
      stableId: string,
      text: string,
    ) => ({
      ...overviewItem(stableId === "shared" ? 1 : 2),
      key: `${source}:${stableId}`,
      recordId: `${source}-${stableId}`,
      stableId,
      source,
      editTarget:
        source === "previous"
          ? null
          : { recordId: `${source}-${stableId}`, source },
      text,
    });
    const linkedModel: StatusOverviewModel = {
      ...model,
      units: [
        {
          ...unit,
          columns: {
            priorCommitments: { availability: "available", items: [] },
            lastWeek: {
              availability: "available",
              items: [
                item("previous", "shared", "Previous shared"),
                item("previous", "other", "Previous other"),
              ],
            },
            currentWeek: {
              availability: "available",
              items: [
                item("current", "shared", "Current shared"),
                item("current", "other", "Current other"),
              ],
            },
            nextWeek: {
              availability: "available",
              items: [
                item("next", "shared", "Next shared"),
                item("next", "other", "Next other"),
              ],
            },
          },
        },
      ],
    };

    const rendered = render(
      <StatusOverview
        model={linkedModel}
        editorSlot={{
          mode: "resolve",
          unitKey: unit.key,
          source: "current",
          recordId: "a-different-record-id",
          stableId: "shared",
          content: <form aria-label="Resolve plan editor" />,
        }}
      />,
    );

    const editor = screen.getByRole("form", { name: "Resolve plan editor" });
    expect(editor.parentElement).toHaveClass("md:col-span-3");
    const previousLane = screen
      .getByText("Previous shared")
      .closest("[data-overview-lineage-lane]");
    const currentSharedLane = screen
      .getByText("Current shared")
      .closest("[data-overview-lineage-lane]");
    const nextLane = screen
      .getByText("Next shared")
      .closest("[data-overview-lineage-lane]");
    for (const lane of [previousLane, currentSharedLane, nextLane]) {
      expect(lane).not.toHaveClass("hidden");
      expect(lane).toHaveClass("md:flex");
    }
    expect(
      currentSharedLane?.querySelector("[data-overview-item-preview]"),
    ).not.toBeNull();
    const matchedRow = currentSharedLane?.parentElement ?? null;
    expect(matchedRow?.lastElementChild).toContainElement(editor);
    expect(
      screen.getByText("Current other").closest("[data-overview-lineage-lane]"),
    ).not.toHaveClass("md:col-span-3");
    const otherRow =
      screen.getByText("Current other").closest("[data-overview-lineage-lane]")
        ?.parentElement ?? null;
    expect(otherRow).not.toContainElement(editor);
    expect(screen.getAllByRole("form")).toHaveLength(1);

    rendered.rerender(<StatusOverview model={linkedModel} />);
    expect(
      screen
        .getByText("Previous shared")
        .closest("[data-overview-lineage-lane]"),
    ).toHaveClass("block");
    expect(
      screen
        .getByText("Current shared")
        .closest("[data-overview-lineage-lane]"),
    ).toHaveClass("block");
    expect(
      screen.getByText("Next shared").closest("[data-overview-lineage-lane]"),
    ).toHaveClass("block");
    const currentHeader = document.getElementById(
      "status-overview-current-week-heading",
    );
    const currentLane = screen
      .getByText("Current shared")
      .closest("[data-overview-lineage-lane]");
    expect(currentHeader).toHaveAttribute("id");
    expect(currentLane).toHaveAttribute("aria-labelledby", currentHeader?.id);
    expect(
      screen.getByText("Current shared").closest("[data-overview-item-slot]"),
    ).toHaveClass("md:h-full", "md:flex-1");
    expect(screen.queryByText(/Drag this/i)).not.toBeInTheDocument();
  });

  it("names a noneditable empty temporal cell instead of leaving only a dash", () => {
    const unit = model.units[0];
    if (!unit) throw new Error("Expected one overview unit");
    const current = overviewItem(1);
    const readOnlyModel: StatusOverviewModel = {
      ...model,
      units: [
        {
          ...unit,
          columns: {
            lastWeek: { availability: "available", items: [] },
            priorCommitments: {
              availability: "available",
              items: [
                {
                  ...current,
                  key: "previous:item-1",
                  source: "previous",
                  editTarget: null,
                },
              ],
            },
            currentWeek: { availability: "available", items: [current] },
            nextWeek: { availability: "available", items: [] },
          },
        },
      ],
    };

    render(<StatusOverview model={readOnlyModel} />);

    const emptyLane = document.querySelector(
      '[data-overview-lineage-lane="next"]',
    );
    expect(emptyLane).toHaveClass("overview-empty-lane");
    expect(emptyLane).toHaveTextContent("No entry in Next week");
    expect(emptyLane).not.toHaveTextContent("7–13 Sep 2026");
    expect(screen.getByText("Nothing planned.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add next step" })).toBeNull();
  });

  it("keeps all labelled week sections visible on mobile without next-step controls", () => {
    const unit = model.units[0];
    if (!unit) throw new Error("Expected one overview unit");
    const current = overviewItem(1);
    const linkedModel: StatusOverviewModel = {
      ...model,
      units: [
        {
          ...unit,
          columns: {
            lastWeek: { availability: "available", items: [] },
            priorCommitments: {
              availability: "available",
              items: [
                {
                  ...current,
                  key: "previous:item-1",
                  source: "previous",
                  editTarget: null,
                },
              ],
            },
            currentWeek: { availability: "available", items: [current] },
            nextWeek: { availability: "available", items: [] },
          },
        },
      ],
    };

    render(<StatusOverview model={linkedModel} />);

    for (const label of ["Last week", "This week", "Next week"]) {
      expect(screen.getAllByText(label).length).toBeGreaterThanOrEqual(1);
    }
    expect(screen.getAllByText("This week").length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: "Add next step" })).toBeNull();
  });

  it("keeps equal record IDs isolated to the editor slot unit", () => {
    const first = model.units[0];
    if (!first) throw new Error("Expected one overview unit");
    const sharedRecordItem = (text: string) => ({
      ...overviewItem(1),
      key: `current:${text}`,
      stableId: null,
      text,
    });
    const second = {
      ...first,
      key: "activity:activity-2",
      id: "activity-2",
      name: "Release duty",
      columns: {
        ...first.columns,
        currentWeek: {
          availability: "available" as const,
          items: [sharedRecordItem("Second unit update")],
        },
      },
    };
    const scopedModel: StatusOverviewModel = {
      ...model,
      units: [
        {
          ...first,
          columns: {
            ...first.columns,
            currentWeek: {
              availability: "available",
              items: [sharedRecordItem("First unit update")],
            },
          },
        },
        second,
      ],
    };

    render(
      <StatusOverview
        model={scopedModel}
        editorSlot={{
          mode: "edit",
          unitKey: first.key,
          source: "current",
          recordId: "item-1",
          stableId: null,
          content: <form aria-label="First unit editor" />,
        }}
      />,
    );

    expect(screen.getAllByRole("form")).toHaveLength(1);
    expect(
      within(
        screen.getByRole("article", { name: "Activity Release duty" }),
      ).getByText("Second unit update"),
    ).toBeInTheDocument();
  });

  it("keeps independent Current and Next items on separate rows", () => {
    const unit = model.units[0];
    if (!unit) throw new Error("Expected one overview unit");
    const next = {
      ...overviewItem(8),
      key: "next:independent",
      recordId: "item-1",
      stableId: "next-independent",
      source: "next" as const,
      editTarget: { recordId: "item-1", source: "next" as const },
      text: "Independent next update",
    };
    const independentModel: StatusOverviewModel = {
      ...model,
      units: [
        {
          ...unit,
          columns: {
            ...unit.columns,
            nextWeek: { availability: "available", items: [next] },
          },
        },
      ],
    };
    render(<StatusOverview model={independentModel} />);

    expect(screen.getByText("Work item 1")).toBeInTheDocument();
    expect(screen.getAllByText("Work item 1")).toHaveLength(1);
    expect(screen.getAllByText("Independent next update")).toHaveLength(1);
    expect(screen.getByText("Work item 1").closest("li")).not.toBe(
      screen.getByText("Independent next update").closest("li"),
    );
  });

  it("uses Add item entry points", () => {
    const unit = model.units[0];
    if (!unit) throw new Error("Expected one overview unit");
    const onAddItem = vi.fn();
    render(<StatusOverview model={model} onAddItem={onAddItem} />);
    expect(screen.queryByTestId("report-unit-footer")).not.toBeInTheDocument();
    expect(screen.queryByRole("form")).not.toBeInTheDocument();
    expect(
      screen.getByRole("textbox", {
        name: addTo("Current"),
      }),
    ).toBeInTheDocument();
    expect(
      screen.getAllByRole("textbox", {
        name: /Add what happened|Plan something/,
      }),
    ).toHaveLength(2);
  });

  it("opens a status menu from the icon and the canonical editor from the text", async () => {
    const user = userEvent.setup();
    const onEditItem = vi.fn();
    const onResolvePlan = vi.fn();
    const onSetStatus = vi.fn();
    render(
      <StatusOverview
        model={model}
        onEditItem={onEditItem}
        onResolvePlan={onResolvePlan}
        onSetStatus={onSetStatus}
      />,
    );

    const status = screen.getByRole("button", {
      name: "Choose outcome: Work item 1. Status: In progress · Unplanned",
    });
    expect(status).toHaveAttribute(
      "data-overview-focus",
      "edit:current:item-1",
    );

    await user.click(status);
    await user.click(screen.getByRole("menuitem", { name: "Paused…" }));
    expect(
      screen.getByRole("textbox", { name: "Paused reason — Work item 1" }),
    ).toBeVisible();
    expect(onSetStatus).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onEditItem).not.toHaveBeenCalled();

    await user.click(
      screen.getByRole("button", { name: "Edit text: Work item 1, This week" }),
    );
    expect(onEditItem).toHaveBeenCalledWith({
      recordId: "item-1",
      source: "current",
    });
    expect(onResolvePlan).not.toHaveBeenCalled();
  });
});
