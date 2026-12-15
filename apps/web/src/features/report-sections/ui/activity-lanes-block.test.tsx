// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import type { ItemColumn } from "../model/lead-submit-readiness/next-week-columns";
import type { KanbanItem } from "../model/status-overview-next-step/types";
import { ActivityLanesBlock } from "./activity-lanes-block";

function laneItem(id: string): KanbanItem {
  return {
    id,
    parent: { kind: "activity", id: "act-a" },
    productId: null,
    productName: "Jira triage duty",
    activityId: "act-a",
    activityName: "Jira triage duty",
    status: "in-progress",
    text: `row ${id}`,
    author: "Тимлид 1",
    stageNames: [],
  };
}

const LANE: ItemColumn = {
  key: "activity:act-a",
  parent: { kind: "activity", id: "act-a" },
  productId: null,
  productName: "Jira triage duty",
  activityId: "act-a",
  items: [laneItem("a1"), laneItem("a2")],
};

describe("ActivityLanesBlock", () => {
  it("renders the kicker, lane header, injected items, and an activity-seeded + Add", async () => {
    const onAdd = vi.fn();
    const user = userEvent.setup();
    render(
      <ActivityLanesBlock
        lanes={[LANE]}
        readOnly={false}
        onAdd={onAdd}
        renderItem={(item) => <div key={item.id}>{item.text}</div>}
      />,
    );

    expect(screen.getByRole("heading", { name: "Project activities" })).toBeInTheDocument();
    expect(screen.getByText("Jira triage duty")).toBeInTheDocument();
    expect(screen.getByText("row a1")).toBeInTheDocument();
    expect(screen.getByText("row a2")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Add item to Jira triage duty" }));
    expect(onAdd).toHaveBeenCalledWith({ activityId: "act-a" });
  });

  it("renders an empty lane with '+ Add' and 'No items yet' for an attached activity", async () => {
    const onAdd = vi.fn();
    const user = userEvent.setup();
    const emptyLane: ItemColumn = {
      key: "activity:act-b",
      parent: { kind: "activity", id: "act-b" },
      productId: null,
      productName: "Ops rotation",
      activityId: "act-b",
      items: [],
    };
    render(
      <ActivityLanesBlock
        lanes={[emptyLane]}
        readOnly={false}
        onAdd={onAdd}
        renderItem={(item) => <div key={item.id}>{item.text}</div>}
      />,
    );

    expect(screen.getByText("Ops rotation")).toBeInTheDocument();
    expect(screen.getByText("No items yet")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Add item to Ops rotation" }));
    expect(onAdd).toHaveBeenCalledWith({ activityId: "act-b" });
  });

  it("self-suppresses when there are no lanes", () => {
    const { container } = render(
      <ActivityLanesBlock lanes={[]} readOnly={false} onAdd={vi.fn()} renderItem={() => null} />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("read-only renders lanes without any + Add", () => {
    render(
      <ActivityLanesBlock
        lanes={[LANE]}
        readOnly={true}
        onAdd={vi.fn()}
        renderItem={(item) => <div key={item.id}>{item.text}</div>}
      />,
    );
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByText("row a1")).toBeInTheDocument();
  });
});
