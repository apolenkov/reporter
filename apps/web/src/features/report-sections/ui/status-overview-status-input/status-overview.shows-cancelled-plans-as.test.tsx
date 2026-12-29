import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import type { StatusOverviewModel } from "../../model/status-overview-next-step/status-overview";
import { StatusOverview } from "../status-overview/status-overview";
import { addTo, model, overviewItem } from "./status-overview.fixtures";

describe("StatusOverview", () => {
  it("shows cancelled plans as non-editable, with reason, audit, and restore callback", async () => {
    const user = userEvent.setup();
    const onEditItem = vi.fn();
    const onRestorePlan = vi.fn();
    const baseUnit = model.units[0];
    if (!baseUnit) throw new Error("Expected one overview unit");
    const cancelled = {
      ...overviewItem(1),
      editTarget: null,
      canResolve: false,
      canRestore: true,
      resolution: {
        kind: "wont_do" as const,
        eventId: "event-1",
        reason: "The dependency closed.",
        actorId: "lead-1",
        actorName: "Lead",
        occurredAt: "2026-09-05T12:00:00.000Z",
        previousState: {
          type: "current" as const,
          workflowStatus: "in_progress" as const,
          pausedReason: null,
          nextStepText: null,
          text: "Cancelled delivery",
        },
      },
      outcomeHistory: [
        {
          id: "event-1",
          stableId: "item-1",
          outcome: "wont_do" as const,
          reason: "The dependency closed.",
          actorId: "lead-1",
          actorName: "Lead",
          occurredAt: "2026-09-05T12:00:00.000Z",
          beforeState: {
            type: "current" as const,
            workflowStatus: "in_progress" as const,
            pausedReason: null,
            nextStepText: null,
            text: "Delivered the API",
          },
          afterState: {
            type: "current" as const,
            workflowStatus: "done" as const,
            pausedReason: null,
            nextStepText: null,
            text: "Promoted next step",
          },
          reversesEventId: null,
        },
      ],
    };
    render(
      <StatusOverview
        model={{
          ...model,
          units: [
            {
              ...baseUnit,
              columns: {
                ...baseUnit.columns,
                currentWeek: { availability: "available", items: [cancelled] },
              },
            },
          ],
        }}
        onEditItem={onEditItem}
        onRestorePlan={onRestorePlan}
      />,
    );

    expect(screen.queryByRole("button", { name: /Work item 1: Edit text/ })).toBeNull();
    expect(screen.getByText(/Won't do · The dependency closed/)).toBeVisible();
    const restore = screen.getByRole("button", {
      name: "Restore",
    });
    expect(restore).toHaveAttribute("data-overview-focus", "restore:current:item-1");

    await user.click(restore);
    expect(onRestorePlan).toHaveBeenCalledWith(
      expect.objectContaining({ text: "Work item 1" }),
      "restore:current:item-1",
    );

    const audit = screen.getByText("History").closest("details");
    if (!audit) throw new Error("Expected outcome audit disclosure");
    await user.click(screen.getByText("History"));
    expect(audit).toHaveTextContent("Marked Won't do by Lead");
    expect(audit).toHaveTextContent("2026-09-05 12:00 UTC");
    expect(audit).toHaveTextContent("Previous: Delivered the API");
  });

  it("keeps all independent rows visible across temporal lanes", () => {
    const baseUnit = model.units[0];
    if (!baseUnit) throw new Error("Expected one overview unit");
    const independentModel: StatusOverviewModel = {
      ...model,
      units: [
        {
          ...baseUnit,
          columns: {
            ...baseUnit.columns,
            nextWeek: {
              availability: "available",
              items: [1, 2, 3].map((index) => ({
                ...overviewItem(index),
                key: `next:item-${String(index)}`,
                recordId: `next-item-${String(index)}`,
                stableId: `next-lineage-${String(index)}`,
                source: "next" as const,
                editTarget: {
                  recordId: `next-item-${String(index)}`,
                  source: "next" as const,
                },
                text: `Next item ${String(index)}`,
              })),
            },
          },
        },
      ],
    };
    render(<StatusOverview model={independentModel} />);

    const nextThird = screen.getByText("Next item 3");

    expect(screen.getByText("Work item 3")).toBeVisible();
    expect(nextThird).toBeVisible();
  });

  it("allows reading full previous text without offering a write action", () => {
    const baseUnit = model.units[0];
    if (!baseUnit) throw new Error("Expected one overview unit");
    const inertModel: StatusOverviewModel = {
      ...model,
      units: [
        {
          ...baseUnit,
          columns: {
            ...baseUnit.columns,
            priorCommitments: { availability: "available", items: [] },
            lastWeek: {
              availability: "available",
              items: [
                {
                  ...overviewItem(8),
                  key: "previous:item-8",
                  source: "previous",
                  editTarget: null,
                  text: "Immutable prior plan",
                },
              ],
            },
            currentWeek: {
              availability: "available",
              items: [
                {
                  ...overviewItem(9),
                  editTarget: null,
                  text: "Submitted current item",
                },
              ],
            },
          },
        },
      ],
    };
    render(<StatusOverview model={inertModel} onEditItem={vi.fn()} />);

    expect(screen.getByText("Immutable prior plan")).toBeInTheDocument();
    expect(screen.getByText("Submitted current item")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Immutable prior plan: Edit text/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Submitted current item: Edit text/ })).toBeNull();
  });

  it('renders canonical status and all three real period ranges without a "Not in prior plan" label', () => {
    render(<StatusOverview model={model} />);

    expect(screen.getByText("Blocked")).toBeInTheDocument();
    expect(screen.getByText("Products: Payments, Mobile")).toBeInTheDocument();
    expect(screen.getAllByText("24–30 Aug 2026").length).toBeGreaterThan(0);
    expect(screen.getAllByText("31 Aug–6 Sep 2026").length).toBeGreaterThan(0);
    expect(screen.getAllByText("7–13 Sep 2026").length).toBeGreaterThan(0);
    expect(screen.queryByText("Not in prior plan")).toBeNull();
  });

  it.each(["empty", "on-track"] as const)(
    "suppresses the non-actionable %s health badge",
    (status) => {
      const unit = model.units[0];
      if (!unit) throw new Error("Expected one overview unit");
      render(<StatusOverview model={{ ...model, units: [{ ...unit, status }] }} />);

      expect(screen.queryByText("No status")).toBeNull();
      expect(screen.queryByText("On track")).toBeNull();
      expect(screen.getByText("Incident duty")).toBeVisible();
    },
  );

  it("shows progress as the status icon and keeps the row grid", () => {
    render(<StatusOverview model={model} onEditItem={vi.fn()} onSetStatus={vi.fn()} />);

    const status = screen.getByRole("button", {
      name: "All statuses: Work item 1",
    });
    expect(status).toHaveAttribute("data-overview-focus", "edit:current:item-1");
    const preview = status.closest("[data-overview-item-preview]");
    expect(preview).not.toHaveTextContent("In progress");
    expect(preview).not.toHaveTextContent("Not in prior plan");
    const row = status.closest("[data-testid=overview-lineage-row]");
    expect(row).toHaveTextContent(/^1\./);
  });

  it("offers one full-report edit action instead of repeating it per row", () => {
    render(<StatusOverview model={model} detailsHref="/report?mode=edit" />);

    expect(screen.getAllByRole("link", { name: "Risks & decisions" })).toHaveLength(1);
    expect(screen.getByRole("link", { name: "Risks & decisions" })).toHaveAttribute(
      "href",
      "/report?mode=edit",
    );
  });

  it("groups products and activities, keeps long names readable, and exposes one Add target per unit", async () => {
    const user = userEvent.setup();
    const onAddItem = vi.fn();
    const activity = model.units[0];
    if (!activity) throw new Error("Expected one overview unit");
    const longProductName = "Marketing platform with a deliberately long name";
    const product = {
      ...activity,
      key: "product:product-1",
      id: "product-1",
      kind: "product" as const,
      name: longProductName,
      linkedProducts: [],
      columns: {
        ...activity.columns,
        currentWeek: { availability: "available" as const, items: [] },
        nextWeek: { availability: "available" as const, items: [] },
      },
    };

    render(
      <StatusOverview model={{ ...model, units: [product, activity] }} onAddItem={onAddItem} />,
    );

    const products = screen.getByRole("region", { name: "Products" });
    const activities = screen.getByRole("region", {
      name: "Activities",
    });
    expect(within(products).getByText("1")).toBeVisible();
    expect(within(activities).getByText("1")).toBeVisible();

    const longName = screen.getByText(longProductName);
    expect(longName).not.toHaveClass("truncate");
    expect(longName).toHaveClass("break-words");

    expect(
      screen.getByRole("textbox", {
        name: `Add what happened — ${longProductName}, This week`,
      }),
    ).toBeVisible();
    expect(
      screen.getByRole("textbox", {
        name: addTo("Current"),
      }),
    ).toBeVisible();
    expect(
      screen.queryByRole("button", {
        name: `Add previously planned week update to ${longProductName}`,
      }),
    ).not.toBeInTheDocument();

    await user.type(
      screen.getByRole("textbox", {
        name: addTo("Current"),
      }),
      "A",
    );
    expect(onAddItem).toHaveBeenCalledWith(
      {
        source: "current",
        unitKind: "activity",
        unitId: "activity-1",
      },
      "A",
    );
  });

  it("hides quick-add for historical units even when a handler exists", () => {
    const onAddItem = vi.fn();
    const activity = model.units[0];
    if (!activity) throw new Error("Expected one overview unit");
    render(
      <StatusOverview
        model={{
          ...model,
          units: [{ ...activity, historical: true }],
        }}
        onAddItem={onAddItem}
      />,
    );

    expect(screen.getByText("Work item 1")).toBeVisible();
    expect(
      screen.queryByRole("textbox", {
        name: /Add what happened|Plan something/,
      }),
    ).toBeNull();
    expect(document.querySelectorAll("[data-overview-create-origin]")).toHaveLength(0);
  });

  it("offers labelled Add item actions", async () => {
    const user = userEvent.setup();
    const onAddItem = vi.fn();
    render(<StatusOverview model={model} onAddItem={onAddItem} />);

    const article = screen.getByRole("article", {
      name: "Activity Incident duty",
    });
    const add = within(article).getByRole("textbox", {
      name: addTo("Current"),
    });
    expect(add).toHaveAttribute("placeholder", "+ What happened this week");
    expect(add).not.toHaveClass("opacity-0");
    expect(add).toHaveClass("min-h-11");
    expect(article.querySelector("[data-overview-mobile-create]")).toBeNull();
    expect(document.querySelectorAll("[data-overview-create-origin]")).toHaveLength(0);
    expect(screen.queryByRole("button", { name: /^Add (current|next) week update/ })).toBeNull();

    await user.type(add, "A");
    expect(onAddItem).toHaveBeenLastCalledWith(
      {
        source: "current",
        unitKind: "activity",
        unitId: "activity-1",
      },
      "A",
    );
    await user.type(
      within(article).getByRole("textbox", {
        name: addTo("Next"),
      }),
      "A",
    );
    expect(onAddItem).toHaveBeenLastCalledWith(
      {
        source: "next",
        unitKind: "activity",
        unitId: "activity-1",
      },
      "A",
    );
  });

  it("renders no creation controls without an add handler", () => {
    render(<StatusOverview model={model} />);

    expect(document.querySelectorAll("[data-overview-create-origin]")).toHaveLength(0);
    expect(
      screen.queryByRole("button", {
        name: /^Add (item|current week|next week)/,
      }),
    ).not.toBeInTheDocument();
  });

  it("offers weekly editing only on a current project with no configured stages", () => {
    const unit = model.units[0];
    if (!unit) throw new Error("Expected one overview unit");
    const project = {
      ...unit,
      kind: "product" as const,
      activityFields: { titleOverride: null, description: null, catalogueName: unit.name },
    };
    const display = (unstaged: boolean, historical = false) => (
      <StatusOverview
        model={{ ...model, units: [{ ...project, unstaged, historical }] }}
        activityFieldsEditable
        onActivityFieldsChange={vi.fn()}
      />
    );
    const { rerender } = render(display(true));
    const edit = () => screen.queryByRole("button", { name: /Edit weekly fields/ });
    expect(edit()).toBeInTheDocument();
    rerender(display(false));
    expect(edit()).not.toBeInTheDocument();
    rerender(display(true, true));
    expect(edit()).not.toBeInTheDocument();
  });

  it("keeps a historical Activity visible without the weekly fields editor", () => {
    const onActivityFieldsChange = vi.fn();
    const activity = model.units[0];
    if (!activity) throw new Error("Expected one overview unit");
    const fields = {
      titleOverride: null,
      description: null,
      catalogueName: "Incident duty",
    };
    const { rerender } = render(
      <StatusOverview
        model={{ ...model, units: [{ ...activity, activityFields: fields }] }}
        activityFieldsEditable
        onActivityFieldsChange={onActivityFieldsChange}
      />,
    );
    expect(
      screen.getByRole("button", {
        name: "Edit weekly fields for Incident duty",
      }),
    ).toBeInTheDocument();

    rerender(
      <StatusOverview
        model={{
          ...model,
          units: [{ ...activity, historical: true, activityFields: fields }],
        }}
        activityFieldsEditable
        onActivityFieldsChange={onActivityFieldsChange}
      />,
    );
    expect(screen.getByText("Work item 1")).toBeVisible();
    expect(screen.getByText("Historical")).toBeVisible();
    expect(screen.queryByRole("form", { name: /Weekly fields/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Edit weekly fields/ })).toBeNull();
    expect(screen.queryByText("Save weekly fields")).toBeNull();
    expect(onActivityFieldsChange).not.toHaveBeenCalled();
  });

  it("discloses Activity weekly fields only from the edit control and returns focus on cancel", async () => {
    const user = userEvent.setup();
    const onActivityFieldsChange = vi.fn();
    const activity = model.units[0];
    if (!activity) throw new Error("Expected one overview unit");
    const fields = {
      titleOverride: null,
      description: "Partner blocks API access",
      catalogueName: "Incident duty",
    };
    render(
      <StatusOverview
        model={{ ...model, units: [{ ...activity, activityFields: fields }] }}
        activityFieldsEditable
        onActivityFieldsChange={onActivityFieldsChange}
      />,
    );

    expect(screen.queryByRole("form", { name: /Weekly fields/ })).toBeNull();
    expect(screen.queryByRole("textbox", { name: /Weekly title/ })).toBeNull();
    expect(screen.getByText("Partner blocks API access")).toBeVisible();

    const edit = screen.getByRole("button", {
      name: "Edit weekly fields for Incident duty",
    });
    await user.click(edit);
    expect(screen.getByRole("form", { name: "Weekly fields for Incident duty" })).toBeVisible();
    expect(
      screen.queryByRole("button", {
        name: "Edit weekly fields for Incident duty",
      }),
    ).toBeNull();

    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("form", { name: /Weekly fields/ })).toBeNull();
    expect(
      screen.getByRole("button", {
        name: "Edit weekly fields for Incident duty",
      }),
    ).toHaveFocus();
    expect(onActivityFieldsChange).not.toHaveBeenCalled();
  });

  it("does not render quick-add controls when no create handler is provided", () => {
    render(<StatusOverview model={model} />);

    expect(screen.queryByRole("button", { name: /Add .* week update/ })).toBeNull();
  });
});

it("collapses the seven stage names under a named button above the weeks", async () => {
  const user = userEvent.setup();
  render(<StatusOverview model={model} />);
  expect(screen.queryByRole("group", { name: "Stage legend" })).not.toBeInTheDocument();
  const toggle = screen.getByRole("button", { name: "Stage legend" });
  expect(toggle).toHaveAttribute("aria-expanded", "false");
  await user.click(toggle);
  expect(toggle).toHaveAttribute("aria-expanded", "true");
  expect(
    within(screen.getByRole("group", { name: "Stage legend" })).getAllByRole("img"),
  ).toHaveLength(7);
  expect(screen.getByText("How it went · read-only")).toBeVisible();
});
