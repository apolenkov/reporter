// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { act, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { expectDefined } from "../../../../test-utils/expect-defined";
import {
  PLATFORM,
  PORTAL,
  portalProduct,
  productsOf,
} from "../../model/product-scope/meeting-slide.fixtures";
import { layoutMeetingSlides } from "../../model/product-scope/meeting-slide-layout";
import { MeetingSlideDeck } from "../slide-layout/meeting-slide-deck";
import { MeetingSlideView } from "./meeting-slide";
import { SlidePaper } from "./slide-paper";

describe("SlidePaper", () => {
  it.each([
    ["the first product", PORTAL],
    ["the second product", PLATFORM],
    // Table-driven case: the callback arguments follow the case-tuple positions.
  ])("holds every record of %s once, with its author", (_name, set) => {
    const products = productsOf(set);
    const records = products.flatMap((product) => [
      ...product.risks,
      ...product.current,
      ...product.next,
      ...product.decisions,
    ]);
    render(<SlidePaper products={products} />);

    const rows = screen
      .getAllByRole("listitem")
      .filter((row) => row.dataset.recordId !== undefined);
    expect(rows).toHaveLength(records.length);
    for (const record of records) {
      const row = rows.filter((candidate) => candidate.textContent.includes(record.text));
      expect(row).toHaveLength(1);
      expect(row[0]).toHaveTextContent(record.author);
      if (record.rank !== null) expect(row[0]).toHaveTextContent("Priority");
      if (record.impact !== null) expect(row[0]).toHaveTextContent(record.impact);
    }
  });

  it("names the plan, the stages and the direction a slide leaves out", () => {
    const [product] = productsOf(PORTAL);
    const [risk] = product?.risks ?? [];
    if (product === undefined || risk === undefined) throw new Error("The fixture has no risk");
    const full = {
      ...risk,
      mitigation: "Согласовать модель до пятницы",
      stages: ["Development"],
      directionName: "Исследование новых интеграций",
    };
    render(<SlidePaper products={[{ ...product, risks: [full] }]} />);

    const row = screen.getByText(risk.text, { exact: false }).closest("li");
    expect(row).toHaveTextContent(full.mitigation);
    expect(row).toHaveTextContent("Stages: Development");
    expect(row).toHaveTextContent(full.directionName);
  });

  it("is on the page only while it prints, with every slide of the deck", () => {
    const products = productsOf(PLATFORM);
    render(
      <MeetingSlideDeck
        slides={layoutMeetingSlides(products)}
        selectedKey={null}
        onSelect={vi.fn()}
      />,
    );
    expect(screen.queryByTestId("slide-paper")).not.toBeInTheDocument();

    act(() => {
      window.dispatchEvent(new Event("beforeprint"));
    });
    const paper = screen.getByTestId("slide-paper");
    const total = products.reduce(
      (sum, { risks, current, next, decisions }) =>
        sum + risks.length + current.length + next.length + decisions.length,
      0,
    );
    expect(within(paper).getAllByRole("listitem")).toHaveLength(total);

    act(() => {
      window.dispatchEvent(new Event("afterprint"));
    });
    expect(screen.queryByTestId("slide-paper")).not.toBeInTheDocument();
  });

  it("shows a weekly note on screen and paper without calling it a risk or an empty slide", () => {
    const text = "Weekly note without records";
    const product = {
      ...portalProduct(),
      current: [],
      next: [],
      risks: [],
      decisions: [],
      lines: [],
      directions: [],
      counters: { current: 0, risks: 0, blockers: 0 },
      weeklyNotes: [{ id: "note", name: "", note: text, tail: text, status: null }],
    };
    const slide = expectDefined(layoutMeetingSlides([product])[0]);
    const { rerender } = render(<MeetingSlideView slide={slide} />);
    expect(within(screen.getByTestId("slide-block-current")).getByText(text)).toBeVisible();
    expect(screen.queryByTestId("slide-block-risks")).toBeNull();
    rerender(<SlidePaper products={[product]} />);
    expect(screen.getAllByText(text)).toHaveLength(1);
    expect(screen.queryByRole("paragraph")).toBeNull();
  });
});
