import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { KanbanItem } from "../../../model/status-overview-next-step/types";
import { ItemCard } from "../item-card";

const BASE_ITEM: KanbanItem = {
  id: "item-1",
  parent: { kind: "product", id: "p1" },
  productId: "p1",
  productName: "DevOps Tools",
  activityId: null,
  text: "Implement CI pipeline",
  status: "in-progress",
  author: "Alice Lead",
  stageNames: ["Planning"],
};

const LONG_TEXT =
  "A very long piece of item text that keeps going and going and going well past what three clamped lines can comfortably show in the card.";

describe("ItemCard hints", () => {
  it("clamps the body text and exposes the full text when it is clipped", async () => {
    const item = { ...BASE_ITEM, text: LONG_TEXT };
    const { rerender } = render(<ItemCard item={item} />);
    const body = screen.getByText(LONG_TEXT);
    expect(body).toHaveClass("line-clamp-3");
    expect(body).toHaveTextContent(LONG_TEXT);
    expect(body).not.toHaveAttribute("title");
    expect(body).not.toHaveAttribute("tabindex");
    Object.defineProperty(body, "scrollHeight", { configurable: true, value: 120 });
    Object.defineProperty(body, "clientHeight", { configurable: true, value: 60 });
    rerender(<ItemCard item={item} />);
    expect(body).toHaveAttribute("tabindex", "0");
    body.focus();
    expect(await screen.findByRole("tooltip")).toHaveTextContent(LONG_TEXT);
  });

  it("explains the priority rank on focus", async () => {
    render(<ItemCard item={{ ...BASE_ITEM, priorityRank: 2 }} />);
    const badge = screen.getByRole("img", { name: "Priority 2" });
    badge.focus();
    expect(await screen.findByRole("tooltip")).toHaveTextContent("Priority 2");
  });

  it("exposes the full stage name on focus when a stage tag is clipped", async () => {
    const item = { ...BASE_ITEM, stageNames: ["Development"] };
    const { rerender } = render(<ItemCard item={item} />);
    const badge = screen.getByText("Development");
    expect(badge).not.toHaveAttribute("tabindex");
    Object.defineProperty(badge, "scrollWidth", { configurable: true, value: 120 });
    Object.defineProperty(badge, "clientWidth", { configurable: true, value: 60 });
    rerender(<ItemCard item={item} />);
    expect(badge).toHaveAttribute("tabindex", "0");
    badge.focus();
    expect(await screen.findByRole("tooltip")).toHaveTextContent("Development");
  });
});
