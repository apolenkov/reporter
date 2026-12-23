import { fireEvent, render as rtlRender, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SdlcTooltipProvider } from "../../../shared/ui/feedback/sdlc-tooltip";
import {
  makeReportSectionFixture,
  type ReportSectionFixture,
} from "../../../test-utils/report-section-fixtures";
import { buildSectionSlideModel } from "../model/section-slide-model/section-slide-model";
import { HeadSlideCarousel } from "./head-slide-carousel";
import { StatusSlideDeck } from "./slide-layout/status-slide-deck";

function render(ui: ReactElement) {
  return rtlRender(ui, { wrapper: SdlcTooltipProvider });
}

const makeSection = (over: ReportSectionFixture = {}) =>
  makeReportSectionFixture({
    reportSectionId: "sec-1",
    reportId: "rep-1",
    authorId: "lead-1",
    authorName: "Ирина Смирнова",
    authorRole: "lead",
    version: 1,
    status: "draft",
    submittedAt: null,
    projects: [
      {
        projectId: "p1",
        projectName: "Core Product",
        trafficLight: "green",
        ownedStages: [],
      },
    ],
    items: [],
    risks: [],
    decisions: [],
    activities: [],
    ...over,
  });

describe("HeadSlideCarousel — collision-free keys across paginated pages", () => {
  let originalScrollIntoView: PropertyDescriptor | undefined;
  let scrollIntoViewMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    originalScrollIntoView = Object.getOwnPropertyDescriptor(
      HTMLElement.prototype,
      "scrollIntoView",
    );
    scrollIntoViewMock = vi.fn();
    Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
      configurable: true,
      value: scrollIntoViewMock,
    });
  });

  afterEach(() => {
    if (originalScrollIntoView) {
      Object.defineProperty(HTMLElement.prototype, "scrollIntoView", originalScrollIntoView);
    } else {
      Reflect.deleteProperty(HTMLElement.prototype, "scrollIntoView");
    }
    vi.restoreAllMocks();
  });

  it("renders one card per paginated page and logs no duplicate-key warning", () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const base = buildSectionSlideModel(makeSection());
    // paginateSectionSlides splits one section's items across pages without
    // changing `id` — only `pageIndex` differs — reproducing the exact
    // collision the composite key fixes.
    const pageOne = { ...base, pageIndex: 0, pageTotal: 2 };
    const pageTwo = { ...base, pageIndex: 1, pageTotal: 2 };

    render(<HeadSlideCarousel slides={[pageOne, pageTwo]} selectedIndex={0} onSelect={vi.fn()} />);

    expect(screen.getAllByTestId(/head-slide-card-/)).toHaveLength(2);
    const keyWarning = errorSpy.mock.calls.find((call) =>
      call.some((arg) => String(arg).includes("same key")),
    );
    expect(keyWarning).toBeUndefined();
  });

  it("provides edge-aware arrows and keeps an offscreen card horizontally visible", () => {
    const base = buildSectionSlideModel(makeSection());
    const slides = [0, 1, 2].map((pageIndex) => ({
      ...base,
      ownerName: `Owner ${pageIndex + 1}`,
      pageIndex,
      pageTotal: 3,
    }));
    const onSelect = vi.fn();
    const { rerender } = render(
      <HeadSlideCarousel slides={slides} selectedIndex={0} onSelect={onSelect} />,
    );

    const previous = screen.getByRole("button", { name: "Previous slide" });
    const next = screen.getByRole("button", { name: "Next slide" });
    expect(previous).toBeDisabled();
    expect(next).not.toBeDisabled();

    fireEvent.click(next);
    expect(onSelect).toHaveBeenCalledWith(1);

    const viewport = screen.getByTestId("head-slide-carousel-viewport");
    const selectedCard = screen.getByTestId("head-slide-card-1");
    const scrollToMock = vi.fn();
    Object.defineProperty(viewport, "scrollTo", {
      configurable: true,
      value: scrollToMock,
    });
    Object.defineProperty(viewport, "scrollLeft", {
      configurable: true,
      value: 40,
      writable: true,
    });
    Object.defineProperty(viewport, "clientWidth", {
      configurable: true,
      value: 400,
    });
    vi.spyOn(viewport, "getBoundingClientRect").mockReturnValue(new DOMRect(100, 0, 400, 0));
    vi.spyOn(selectedCard, "getBoundingClientRect").mockReturnValue(new DOMRect(520, 0, 180, 0));

    rerender(<HeadSlideCarousel slides={slides} selectedIndex={1} onSelect={onSelect} />);
    expect(previous).not.toBeDisabled();
    expect(next).not.toBeDisabled();
    expect(screen.getByTestId("head-slide-card-1")).toHaveAttribute("aria-current", "true");
    expect(scrollToMock).toHaveBeenCalledWith({
      left: 460,
      behavior: "smooth",
    });
    expect(scrollIntoViewMock).not.toHaveBeenCalled();

    fireEvent.click(previous);
    expect(onSelect).toHaveBeenLastCalledWith(0);

    rerender(<HeadSlideCarousel slides={slides} selectedIndex={2} onSelect={onSelect} />);
    expect(screen.getByRole("button", { name: "Previous slide" })).not.toBeDisabled();
    expect(screen.getByRole("button", { name: "Next slide" })).toBeDisabled();
  });
});

describe("HeadSlideCarousel — meeting readability", () => {
  const base = buildSectionSlideModel(makeSection());

  function readiness(filled: number, total: number) {
    return Array.from({ length: total }, (_, index) => ({
      id: `field-${String(index)}`,
      label: `Field ${String(index)}`,
      status: index < filled ? ("ready" as const) : ("needs-work" as const),
      detail: "detail",
      required: true,
    }));
  }

  it("shows the slide status glyph and word instead of readiness percent", () => {
    const blocked = buildSectionSlideModel(
      makeSection({
        projects: [
          {
            projectId: "p1",
            projectName: "Core Product",
            trafficLight: "red",
            ownedStages: [],
          },
        ],
      }),
    );
    render(
      <HeadSlideCarousel
        slides={[
          {
            ...blocked,
            score: 100,
            readiness: readiness(5, 5),
          },
        ]}
        selectedIndex={0}
        onSelect={vi.fn()}
      />,
    );

    const status = screen.getByTestId("head-slide-status");
    expect(status).toHaveTextContent("Blockers");
    expect(status.querySelector("svg")).not.toBeNull();
    expect(screen.getByTestId("head-slide-card-0")).not.toHaveTextContent("%");
    expect(screen.queryByTestId("head-slide-coverage")).not.toBeInTheDocument();
  });

  it("shows the filled count only when a required field is missing", () => {
    render(
      <HeadSlideCarousel
        slides={[{ ...base, readiness: readiness(4, 5) }]}
        selectedIndex={0}
        onSelect={vi.fn()}
      />,
    );

    expect(screen.getByTestId("head-slide-coverage")).toHaveTextContent("Filled 4 of 5");
  });

  it("wraps the owner name to two lines and places the counter outside the arrow row", () => {
    const slides = [0, 1, 2].map((pageIndex) => ({
      ...base,
      ownerName: "Customer Insights and Reporting Platform",
      pageIndex,
      pageTotal: 3,
    }));
    render(<HeadSlideCarousel slides={slides} selectedIndex={1} onSelect={vi.fn()} />);

    const card = screen.getByTestId("head-slide-card-1");
    const name = card.querySelector("span");
    expect(name).toHaveClass("line-clamp-2");
    expect(name).not.toHaveClass("truncate");
    expect(card).toHaveClass("w-[180px]");
    const counter = screen.getByTestId("head-slide-counter");
    expect(counter).toHaveTextContent("2 / 3");
    const previous = screen.getByRole("button", { name: "Previous slide" });
    const next = screen.getByRole("button", { name: "Next slide" });
    expect(previous).toHaveClass("size-(--touch-target-min)");
    expect(next).toHaveClass("size-(--touch-target-min)");
    expect(screen.getByTestId("head-slide-carousel")).toHaveClass("flex-col");
    expect(previous.parentElement).not.toContainElement(counter);
    expect(counter.parentElement).toBe(screen.getByTestId("head-slide-carousel"));
    expect(screen.getByTestId("head-slide-carousel-viewport")).toHaveClass("min-w-0", "flex-1");
  });
});

describe("StatusSlideDeck — head carousel status matches the slide header", () => {
  const greenProduct = {
    projectId: "p1",
    projectName: "Core Product",
    trafficLight: "green" as const,
    ownedStages: [],
  };

  function renderHead(section: ReturnType<typeof makeSection>) {
    const slide = buildSectionSlideModel(section);
    render(<StatusSlideDeck slides={[slide]} selectedIndex={0} onSelect={vi.fn()} mode="head" />);
  }

  function expectSameStatusWord(expected: string) {
    const feedWord = screen.getByTestId("head-slide-status").textContent.trim();
    const headerWord = screen.getByTestId("slide-status-badge").textContent.trim();
    expect(headerWord).toBe(expected);
    expect(feedWord).toBe(headerWord);
  }

  it("matches the header for a green product without a priority", () => {
    renderHead(
      makeSection({
        projects: [greenProduct],
        items: [
          {
            projectId: "p1",
            activityId: null,
            type: "current",
            text: "current work",
            tag: "",
            carriedOver: false,
            workflowStatus: "in_progress",
          },
        ],
      }),
    );

    expectSameStatusWord("On track");
  });

  it("matches the header for a green product and a red activity", () => {
    renderHead(
      makeSection({
        projects: [greenProduct],
        items: [
          {
            projectId: "p1",
            activityId: null,
            type: "current",
            text: "current work",
            tag: "",
            carriedOver: false,
            workflowStatus: "in_progress",
            priorityRank: 1,
          },
        ],
        activities: [
          {
            activityId: "act-1",
            activityName: "Support",
            status: "red",
            derivedStatus: null,
            linkedProducts: [{ productId: "p1", productName: "Core Product" }],
          },
        ],
      }),
    );

    expectSameStatusWord("Blockers");
  });

  it("matches the header for a green product without current or next records", () => {
    renderHead(makeSection({ projects: [greenProduct] }));

    expectSameStatusWord("On track");
  });
});
