// @vitest-environment jsdom
// A risk or decision is raised from the Product or Activity it belongs to
// (openspec: lead-contextual-quick-entry, "A record is started from its
// reporting unit").
import "@testing-library/jest-dom/vitest";

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { RecordSummary } from "../../../../shared/ui/report-shell/record-summary";
import type { StatusOverviewUnit } from "../../model/status-overview-next-step/status-overview";
import {
  OverviewUnitRecords,
  OverviewUnitSavedRecordsList,
} from "../overview-record-context/overview-unit-records";
import { StatusOverviewTimelineFooter } from "./status-overview-timeline-footer";

function unit(overrides: Partial<StatusOverviewUnit> = {}): StatusOverviewUnit {
  return {
    key: "product:product-1",
    id: "product-1",
    kind: "product",
    name: "Billing",
    historical: false,
    status: "on-track",
    stages: [],
    linkedProducts: [],
    columns: {
      lastWeek: { availability: "available", items: [] },
      priorCommitments: { availability: "available", items: [] },
      currentWeek: { availability: "available", items: [] },
      nextWeek: { availability: "available", items: [] },
    },
    ...overrides,
  };
}

describe("unit risk and decision starts", () => {
  it("keeps the unit editor visible when starts are disabled without assigning a week", () => {
    render(
      <StatusOverviewTimelineFooter
        unit={unit()}
        recordSlot={{
          unitKey: unit().key,
          content: <form aria-label="Risk input">Retained input</form>,
        }}
      />,
    );
    const form = screen.getByRole("form", { name: "Risk input" });
    expect(form.closest("[data-overview-create-lane]")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("binds a record raised from an Activity to that Activity", async () => {
    const onAddRecord = vi.fn();
    render(
      <OverviewUnitRecords
        unit={unit({ key: "activity:a-1", id: "a-1", kind: "activity" })}
        onAddRecord={onAddRecord}
      />,
    );

    await userEvent.click(screen.getByRole("button", { name: "+ Risk" }));

    expect(onAddRecord).toHaveBeenCalledWith({
      kind: "risk",
      unitKind: "activity",
      unitId: "a-1",
    });

    await userEvent.click(screen.getByRole("button", { name: "+ Decision" }));

    expect(onAddRecord).toHaveBeenCalledWith({
      kind: "decision",
      unitKind: "activity",
      unitId: "a-1",
    });
  });

  it("offers no start where records cannot be written", () => {
    const { rerender } = render(<StatusOverviewTimelineFooter unit={unit()} onAddItem={vi.fn()} />);
    expect(screen.queryByRole("button", { name: /Add risk/u })).toBeNull();

    rerender(
      <StatusOverviewTimelineFooter
        unit={unit({ historical: true })}
        onAddItem={vi.fn()}
        onAddRecord={vi.fn()}
      />,
    );
    expect(screen.queryByRole("button")).toBeNull();
  });
});

it("starts contextual risk and decision records directly from the header actions", async () => {
  const open = vi.fn();
  render(<OverviewUnitRecords unit={unit()} onAddRecord={open} />);
  expect(screen.queryByText("0 risks · 0 decisions")).toBeNull();
  await userEvent.click(screen.getByRole("button", { name: "+ Risk" }));
  expect(open).toHaveBeenCalledWith({
    kind: "risk",
    unitKind: "product",
    unitId: "product-1",
  });
  await userEvent.click(screen.getByRole("button", { name: "+ Decision" }));
  expect(open).toHaveBeenCalledWith({
    kind: "decision",
    unitKind: "product",
    unitId: "product-1",
  });
});

it("focuses the inline unit record row directly from the bottom summary", async () => {
  const entry = {
    id: "risk-1",
    text: "Release delay",
    impact: "One day",
    productName: "Billing",
  };
  const billingUnit = unit({
    records: [
      {
        key: "risk:risk-1",
        kind: "risk",
        text: entry.text,
        details: [],
      },
    ],
  });
  render(
    <>
      <article>
        <OverviewUnitRecords unit={billingUnit} onAddRecord={undefined} />
        <OverviewUnitSavedRecordsList unit={billingUnit} />
      </article>
      <RecordSummary
        kind="risk"
        records={[entry]}
        onEdit={undefined}
        incompleteLabel={() => "Unfinished"}
      />
    </>,
  );
  expect(screen.getByText("1 risk · 0 decisions")).toBeInTheDocument();
  await userEvent.click(screen.getByRole("link", { name: "Show in report: Release delay" }));
  expect(document.getElementById("show-in-report:risk:risk-1")).toHaveFocus();
});
