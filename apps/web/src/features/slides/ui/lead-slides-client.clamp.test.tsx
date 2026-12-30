// @vitest-environment jsdom
// The viewed slide must stay a real one when the slide list shrinks.

import "@testing-library/jest-dom/vitest";

import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { buildSectionSlideModel } from "../model/section-slide-model/section-slide-model";
import { item, makeSection } from "./tests/slide-section.fixtures";

const holder = vi.hoisted(() => ({ slides: [] as unknown[] }));

vi.mock("./use-lead-slides-data/use-lead-slides-data", () => ({
  useLeadSlidesData: () => ({
    inReportMode: false,
    targetReportId: "report-1",
    isLoading: false,
    isError: false,
    slides: holder.slides,
    section: null,
    formData: null,
    canInlineEdit: false,
    refetchSection: () => undefined,
  }),
}));

vi.mock("./use-lead-slides-data/use-slide-inline-editor", () => ({
  useSlideInlineEditor: () => ({ onRowActivate: undefined, dialogs: null }),
}));

import { LeadSlidesClient } from "./lead-slides-client";

const project = (projectId: string, projectName: string) => ({
  projectId,
  projectName,
  trafficLight: "green" as const,
  ownedStages: [],
});
const ALPHA = project("p1", "Alpha");
const BETA = project("p2", "Beta");
const GAMMA = project("p3", "Gamma");

// Each product carries one record on purpose: since c5eb31b1f products
// without records share one closing summary slide, and this deck tests the
// selection of a product's own slide.
const deckOf = (...projects: readonly ReturnType<typeof project>[]) => [
  buildSectionSlideModel(
    makeSection({
      projects: [...projects],
      items: projects.map((product) =>
        item({ projectId: product.projectId, text: `${product.projectName} progress` }),
      ),
    }),
  ),
];

const client = () => <LeadSlidesClient foreignContent={undefined} foreignContentPending={false} />;

const openCard = (index: number) => {
  fireEvent.click(screen.getByTestId(`slide-card-${String(index)}`));
};

const viewed = () => screen.getByTestId("meeting-slide").getAttribute("aria-label");

afterEach(() => {
  holder.slides = [];
});

describe("LeadSlidesClient selected slide", () => {
  it("reads the current deck in order and returns to the selected slide", () => {
    holder.slides = deckOf(ALPHA, BETA, GAMMA);
    const { rerender } = render(client());
    openCard(1);
    const toggle = screen.getByRole("button", { name: "Continuous scrolling" });
    fireEvent.click(toggle);

    const slides = screen.getAllByTestId("meeting-slide");
    expect(slides.map((node) => node.getAttribute("aria-label"))).toEqual([
      "Alpha",
      "Beta",
      "Gamma",
    ]);
    expect(screen.getByText(/Alpha progress/)).toBeVisible();
    expect(screen.getByText(/Beta progress/)).toBeVisible();
    expect(screen.getByText(/Gamma progress/)).toBeVisible();
    expect(fireEvent.keyDown(toggle, { key: "Home" })).toBe(true);

    holder.slides = deckOf(BETA, GAMMA);
    rerender(client());
    expect(screen.queryByText(/Alpha progress/)).not.toBeInTheDocument();
    fireEvent.click(toggle);
    expect(viewed()).toBe("Beta");
    expect(screen.getByTestId("slide-card-1")).toBeVisible();
  });

  it("falls back to the first slide when the viewed product is gone", () => {
    holder.slides = deckOf(ALPHA, BETA);
    const { rerender } = render(client());
    openCard(1);
    expect(viewed()).toBe("Beta");

    holder.slides = deckOf(ALPHA);
    rerender(client());

    expect(viewed()).toBe("Alpha");
  });

  it("shows the first slide once slides arrive in an empty deck", () => {
    const { rerender } = render(client());

    holder.slides = deckOf(ALPHA);
    rerender(client());

    expect(viewed()).toBe("Alpha");
  });

  it("keeps the viewed product when a refresh moves it", () => {
    holder.slides = deckOf(ALPHA, BETA, GAMMA);
    const { rerender } = render(client());
    openCard(1);

    holder.slides = deckOf(GAMMA, BETA);
    rerender(client());

    expect(viewed()).toBe("Beta");
  });
});
