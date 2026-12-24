// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { act, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { PLATFORM, PORTAL, productsOf } from "../../model/product-scope/meeting-slide.fixtures";
import { layoutMeetingSlides } from "../../model/product-scope/meeting-slide-layout";
import { MeetingSlideDeck } from "../slide-layout/meeting-slide-deck";
import { SlidePaper } from "./slide-paper";

describe("SlidePaper", () => {
  it.each([
    ["the first product", PORTAL],
    ["the second product", PLATFORM],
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
      if (record.rank !== null) expect(row[0]).toHaveTextContent(`P${String(record.rank)}`);
      if (record.impact !== null) expect(row[0]).toHaveTextContent(record.impact);
    }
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
});
