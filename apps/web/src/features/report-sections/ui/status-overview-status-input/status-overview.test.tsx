import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { LeadReviewFeedback } from "../../../review";
import type { ReportHealthPulse } from "../../model/lead-submit-readiness/report-health-pulse";
import type { StatusOverviewModel } from "../../model/status-overview-next-step/status-overview";
import { healthLocations } from "../overview-week-grid/report-health-pulse";
import { StatusOverview } from "../status-overview/status-overview";
import { model, overviewItem } from "./status-overview.fixtures";

describe("StatusOverview", () => {
  it("reveals a collapsed unit and focuses its commented item from reviewer feedback", async () => {
    const user = userEvent.setup();
    const comments = [
      {
        id: "note-1",
        reviewerId: "head-1",
        reviewerName: "Head",
        text: "Clarify this update.",
        createdAt: new Date("2026-09-05T08:00:00Z"),
      },
    ];
    const unit = model.units[0];
    if (!unit) throw new Error("Expected one unit");
    render(
      <>
        <LeadReviewFeedback
          records={[
            {
              id: "item-5",
              kind: "item",
              text: "Work item 5",
              productName: unit.name,
              comments,
            },
          ]}
          reviews={[]}
        />
        <StatusOverview
          model={{
            ...model,
            units: [
              {
                ...unit,
                columns: {
                  ...unit.columns,
                  currentWeek: {
                    availability: "available",
                    items: [1, 2, 3, 4, 5].map((index) => ({
                      ...overviewItem(index),
                      comments: index === 5 ? comments : [],
                    })),
                  },
                },
              },
            ],
          }}
        />
      </>,
    );
    const target = document.getElementById("review-record:item:item-5");
    await user.click(screen.getByRole("button", { name: `Collapse ${unit.name}` }));
    expect(target?.closest(".hidden")).not.toBeNull();
    await user.click(screen.getByRole("link", { name: "Work item 5" }));
    expect(await screen.findByRole("dialog", { name: "Discussion" })).toBeVisible();
    expect(target?.closest(".hidden, [inert]")).toBeNull();
    expect(
      screen.getByRole("button", {
        name: `Collapse ${unit.name}`,
        hidden: true,
      }),
    ).toHaveAttribute("aria-expanded", "true");
  });

  it("says in the product header that a yellow mark has no risk", () => {
    const [unit] = model.units;
    if (!unit) throw new Error("Expected one unit");
    render(<StatusOverview model={{ ...model, units: [{ ...unit, unbackedMark: "yellow" }] }} />);
    expect(screen.getByText("At-risk status without a risk")).toBeVisible();
  });

  it("names only the unplanned Current item as unplanned, without a badge", () => {
    render(<StatusOverview model={model} />);
    expect(screen.queryByText("Unplanned")).toBeNull();
    const preview = screen
      .getByText("Work item 1")
      .closest<HTMLElement>("[data-overview-item-preview]");
    if (!preview) throw new Error("Expected the item preview");
    expect(within(preview).getByLabelText(/· Unplanned$/)).toBeTruthy();
    expect(screen.getAllByLabelText(/· Unplanned$/)).toHaveLength(1);
  });

  it("uses one clear item grammar without linked-step or drag controls", async () => {
    const user = userEvent.setup();
    const onEditItem = vi.fn();
    const onMoveItem = vi.fn();
    render(<StatusOverview model={model} onEditItem={onEditItem} onMoveItem={onMoveItem} />);

    expect(screen.queryByText(/next step/i)).toBeNull();
    expect(screen.queryByText(/drag/i)).toBeNull();
    expect(screen.queryByRole("group", { name: "Reporting week" })).toBeNull();
    expect(screen.getAllByText("This week").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Next week").length).toBeGreaterThan(0);

    const preview = screen
      .getByText("Work item 1")
      .closest<HTMLElement>("[data-overview-item-preview]");
    if (!preview) throw new Error("Expected the item preview");
    preview.focus();
    await user.keyboard("{Alt>}{ArrowRight}{/Alt}");
    expect(onMoveItem).toHaveBeenCalledWith(
      expect.objectContaining({ recordId: "item-1" }),
      "next",
      "move:current:item-1",
    );
  });

  it("does not intercept Alt+ArrowLeft outside a record", () => {
    const onMoveItem = vi.fn();
    render(<StatusOverview model={model} onMoveItem={onMoveItem} />);
    const heading = screen.getByRole("heading", { name: "Status overview" });
    const event = new KeyboardEvent("keydown", {
      key: "ArrowLeft",
      altKey: true,
      bubbles: true,
      cancelable: true,
    });
    heading.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
    expect(onMoveItem).not.toHaveBeenCalled();
  });

  it("confirms carried Current work through the status icon, with no Confirm button", async () => {
    const user = userEvent.setup();
    const onConfirmItem = vi.fn();
    const onResolvePlan = vi.fn();
    const onEditItem = vi.fn();
    const onSetStatus = vi.fn();
    const unit = model.units[0];
    if (!unit) throw new Error("Expected one overview unit");
    const carried = { ...overviewItem(1), needsConfirmation: true };
    render(
      <StatusOverview
        model={{
          ...model,
          units: [
            {
              ...unit,
              columns: {
                ...unit.columns,
                currentWeek: { availability: "available", items: [carried] },
              },
            },
          ],
        }}
        onConfirmItem={onConfirmItem}
        onResolvePlan={onResolvePlan}
        onEditItem={onEditItem}
        onSetStatus={onSetStatus}
        onMoveItem={vi.fn()}
      />,
    );

    const status = screen.getByRole("button", {
      name: "Status not set",
    });
    expect(status).toHaveAttribute("id", "confirm:current:item-1");
    expect(status).toHaveAttribute("data-overview-focus", "confirm:current:item-1");
    expect(
      screen.queryByRole("button", {
        name: "Confirm Work item 1 for this week",
      }),
    ).toBeNull();
    await user.click(status);
    await user.click(screen.getByRole("menuitem", { name: "Done" }));
    expect(onSetStatus).toHaveBeenCalledWith(
      expect.objectContaining({ recordId: "item-1" }),
      "done",
      { focusKey: "confirm:current:item-1" },
    );
    expect(onEditItem).not.toHaveBeenCalled();
    expect(onResolvePlan).not.toHaveBeenCalled();

    const preview = screen
      .getByText("Work item 1")
      .closest<HTMLElement>("[data-overview-item-preview]");
    if (!preview) throw new Error("Expected the item preview");
    expect(
      within(preview).getByRole("button", {
        name: "Work item 1: Edit text, This week",
      }),
    ).toBeInTheDocument();
    expect(within(preview).queryByRole("button", { name: /^Move/ })).toBeNull();
    await user.click(status);
    expect(screen.queryByRole("menuitem", { name: "Won’t do…" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
  });

  it("keeps the terminal outcome entry inside the status menu", async () => {
    const user = userEvent.setup();
    const onResolvePlan = vi.fn();
    const onEditItem = vi.fn();
    render(
      <StatusOverview
        model={model}
        onResolvePlan={onResolvePlan}
        onEditItem={onEditItem}
        onSetStatus={vi.fn()}
      />,
    );

    const preview = screen
      .getByText("Work item 1")
      .closest<HTMLElement>("[data-overview-item-preview]");
    if (!preview) throw new Error("Expected the item preview");
    expect(within(preview).queryByRole("button", { name: /Resolve plan/ })).toBeNull();

    await user.click(
      within(preview).getByRole("button", {
        name: /^Choose outcome: Work item 1/,
      }),
    );
    await user.click(screen.getByRole("menuitem", { name: "Won’t do…" }));

    expect(onResolvePlan).toHaveBeenCalledWith(
      expect.objectContaining({ recordId: "item-1" }),
      "resolve:current:item-1",
    );
    expect(onEditItem).not.toHaveBeenCalled();
  });

  it("offers no terminal outcome on a derived Next commitment row", async () => {
    const user = userEvent.setup();
    const onResolvePlan = vi.fn();
    const onMoveItem = vi.fn();
    const baseUnit = model.units[0];
    if (!baseUnit) throw new Error("Expected one overview unit");
    const derived = {
      ...overviewItem(1),
      key: "next:item-1",
      source: "next" as const,
      text: "Ship the follow-up",
      editTarget: {
        recordId: "item-1",
        source: "current" as const,
        focusNextStep: true,
      },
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
                currentWeek: { availability: "available", items: [] },
                nextWeek: {
                  availability: "available",
                  items: [derived],
                },
              },
            },
          ],
        }}
        onResolvePlan={onResolvePlan}
        onMoveItem={onMoveItem}
        onSetStatus={vi.fn()}
      />,
    );

    const preview = screen
      .getByText("Ship the follow-up")
      .closest<HTMLElement>("[data-overview-item-preview]");
    if (!preview) throw new Error("Expected the item preview");
    const status = within(preview).queryByRole("button", {
      name: /^Status of Ship the follow-up:/,
    });
    if (status) await user.click(status);
    expect(
      screen.queryByRole("menuitem", {
        name: "Won’t do…",
      }),
    ).toBeNull();
    expect(within(preview).queryByRole("button", { name: /^Move/ })).toBeNull();
    expect(onResolvePlan).not.toHaveBeenCalled();
  });

  it("keeps the terminal outcome on a genuine Next item", async () => {
    const user = userEvent.setup();
    const onResolvePlan = vi.fn();
    const baseUnit = model.units[0];
    if (!baseUnit) throw new Error("Expected one overview unit");
    const genuineNext = {
      ...overviewItem(1),
      key: "next:next-item-1",
      recordId: "next-item-1",
      stableId: "next-lineage-1",
      source: "next" as const,
      text: "Genuine next work",
      editTarget: {
        recordId: "next-item-1",
        source: "next" as const,
      },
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
                currentWeek: { availability: "available", items: [] },
                nextWeek: {
                  availability: "available",
                  items: [genuineNext],
                },
              },
            },
          ],
        }}
        onResolvePlan={onResolvePlan}
        onSetStatus={vi.fn()}
      />,
    );

    const preview = screen
      .getByText("Genuine next work")
      .closest<HTMLElement>("[data-overview-item-preview]");
    if (!preview) throw new Error("Expected the item preview");
    await user.click(within(preview).getByRole("button", { name: /View text,/ }));
    expect(screen.queryByRole("menu")).toBeNull();
    expect(onResolvePlan).not.toHaveBeenCalled();
  });

  it("keeps a locked cancelled carry informational without mutation controls", () => {
    const onConfirmItem = vi.fn();
    const onResolvePlan = vi.fn();
    const baseUnit = model.units[0];
    if (!baseUnit) throw new Error("Expected one overview unit");
    const cancelledCarry = {
      ...overviewItem(1),
      editTarget: null,
      canResolve: false,
      needsConfirmation: true,
      resolution: {
        kind: "wont_do" as const,
        eventId: "event-confirm-carry",
        reason: "No longer needed",
        actorId: "lead-1",
        actorName: "Lead",
        occurredAt: "2026-09-01T09:00:00.000Z",
        previousState: {
          type: "current" as const,
          workflowStatus: "in_progress" as const,
          pausedReason: null,
          nextStepText: null,
          text: "Work item 1",
        },
      },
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
                currentWeek: {
                  availability: "available",
                  items: [cancelledCarry],
                },
              },
            },
          ],
        }}
        onConfirmItem={onConfirmItem}
        onResolvePlan={onResolvePlan}
        onEditItem={vi.fn()}
        onMoveItem={vi.fn()}
      />,
    );

    expect(screen.getByText(/Won't do · No longer needed/)).toBeVisible();
    expect(screen.queryByRole("button", { name: /Status of/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Confirm .* for this week/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Edit / })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Move / })).toBeNull();
    expect(screen.queryByRole("button", { name: /More actions/ })).toBeNull();
    expect(onConfirmItem).not.toHaveBeenCalled();
    expect(onResolvePlan).not.toHaveBeenCalled();
  });

  it("keeps blocked and missing locations visible and names an empty activity", () => {
    const base: ReportHealthPulse["units"][number] = {
      key: "product:payments",
      name: "Payments",
      kind: "product",
      status: "blocked",
      unbackedMark: null,
      historical: false,
      stages: [
        { name: "Delivery", status: "blocked" },
        { name: "Design", status: "empty" },
      ],
      missingStages: ["Design"],
      risks: [],
    };

    expect(healthLocations(base)).toBe("Delivery · Not reported: Design");
    expect(
      healthLocations({
        ...base,
        kind: "activity",
        status: "empty",
        stages: [],
        missingStages: [],
      }),
    ).toBe("Status not reported");
  });

  it("shows complete product health detail and honest healthy or empty summaries", async () => {
    const user = userEvent.setup();
    const sourceUnit = model.units[0];
    if (!sourceUnit) throw new Error("Expected the overview unit fixture");
    const description =
      "A deliberately long dependency description that must remain visible in inspection";
    const impact = "A deliberately long impact explanation that must remain visible in inspection";
    const mitigation = "A deliberately long mitigation plan that must remain visible in inspection";
    const stages = [
      { name: "Discovery", status: "on-track" as const },
      { name: "Analysis", status: "on-track" as const },
      { name: "Design", status: "empty" as const },
      { name: "Development", status: "blocked" as const },
      { name: "Testing", status: "on-track" as const },
      { name: "Release", status: "on-track" as const },
      { name: "Support", status: "on-track" as const },
    ];
    const productModel: StatusOverviewModel = {
      ...model,
      units: [
        {
          ...sourceUnit,
          key: "product:payments",
          id: "payments",
          kind: "product",
          name: "Payments platform with a deliberately long reporting name",
          linkedProducts: [],
          stages,
        },
      ],
    };
    const healthUnit: ReportHealthPulse["units"][number] = {
      key: "product:payments",
      name: "Payments platform with a deliberately long reporting name",
      kind: "product",
      status: "blocked",
      unbackedMark: null,
      historical: false,
      stages,
      missingStages: ["Design"],
      risks: [
        {
          id: "long-risk",
          description,
          impact,
          mitigation,
          severity: "blocked",
          locations: ["Development"],
        },
      ],
    };
    const rendered = render(
      <StatusOverview
        model={productModel}
        health={{
          units: [healthUnit],
          blocked: 1,
          atRisk: 0,
          missing: 1,
          marked: 0,
          total: 1,
        }}
      />,
    );

    await user.click(screen.getByText("Report status"));
    await user.click(
      screen.getByRole("button", {
        name: /^Payments platform with a deliberately long reporting name .*inspect status$/,
      }),
    );
    const detail = screen.getByRole("region", {
      name: "Status for Payments platform with a deliberately long reporting name",
    });
    const stageList = within(detail).getByRole("list", {
      name: "All stages for Payments platform with a deliberately long reporting name",
    });
    for (const stage of stages) {
      expect(within(stageList).getByText(stage.name)).toBeVisible();
    }
    expect(within(detail).getByText(description)).toBeVisible();
    expect(within(detail).getByText(impact)).toBeVisible();
    expect(within(detail).getByText(mitigation)).toBeVisible();
    rendered.unmount();

    const healthy = render(
      <StatusOverview
        model={productModel}
        health={{
          units: [
            {
              ...healthUnit,
              status: "on-track",
              stages: stages.map((stage) => ({
                ...stage,
                status: "on-track" as const,
              })),
              missingStages: [],
              risks: [],
            },
          ],
          blocked: 0,
          atRisk: 0,
          missing: 0,
          marked: 0,
          total: 1,
        }}
      />,
    );
    expect(screen.getByText(/1 current unit healthy/)).toBeVisible();
    healthy.unmount();

    render(
      <StatusOverview
        model={{ ...productModel, units: [] }}
        health={{ units: [], blocked: 0, atRisk: 0, missing: 0, marked: 0, total: 0 }}
      />,
    );
    expect(screen.getByText(/No current reporting units\./)).toBeVisible();
    expect(screen.queryByText("On track")).toBeNull();
  });
});
