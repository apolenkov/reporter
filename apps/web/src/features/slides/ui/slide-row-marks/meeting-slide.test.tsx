// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { expectDefined } from "../../../../test-utils/expect-defined";
import {
  PLATFORM,
  portalProduct,
  productsOf,
} from "../../model/product-scope/meeting-slide.fixtures";
import { layoutMeetingSlides } from "../../model/product-scope/meeting-slide-layout";
import { MeetingSlideView } from "./meeting-slide";

const portal = () => expectDefined(layoutMeetingSlides([portalProduct()])[0]);

const headings = () =>
  screen.getAllByRole("heading", { level: 3 }).map((heading) => heading.textContent);

describe("MeetingSlideView", () => {
  it("names the product once and opens with blockers and risks", () => {
    render(<MeetingSlideView slide={portal()} />);

    expect(screen.getAllByText("Маркетинговый портал")).toHaveLength(1);
    expect(screen.getByTestId("slide-status-badge")).toHaveTextContent("Blockers");
    expect(screen.getByTestId("slide-counts")).toHaveTextContent(
      "8 current · 4 risks, 2 of them blockers",
    );
    expect(headings()).toEqual(["Blockers and risks", "Current work", "Next plans", "Decisions"]);
    expect(screen.queryByText("1 of 1")).not.toBeInTheDocument();
  });

  it("shows kind, author, impact, rank and state in words", () => {
    render(<MeetingSlideView slide={portal()} />);

    const risks = screen.getByTestId("slide-block-risks");
    const first = expectDefined(within(risks).getAllByRole("listitem")[0]);
    expect(first).toHaveTextContent("Blocker");
    expect(first).toHaveTextContent("Липов В.");
    expect(first).toHaveTextContent("задержка старта Dev-фазы на 2 недели");
    expect(risks).toHaveTextContent("Исследование новых интеграций заблокировано");
    const current = screen.getByTestId("slide-block-current");
    const row = expectDefined(within(current).getAllByRole("listitem")[0]);
    expect(row).toHaveTextContent("P1");
    // The word comes with the record, in the language its slides were built in.
    expect(within(row).getByText("В работе")).toHaveClass("sr-only");
    expect(row).toHaveAttribute("data-record-id");
  });

  it("repeats the whole-product counts and names the continued list", () => {
    const second = expectDefined(layoutMeetingSlides(productsOf(PLATFORM))[1]);
    render(<MeetingSlideView slide={second} />);

    expect(screen.getByText("2 of 2")).toBeInTheDocument();
    expect(screen.getByTestId("slide-counts")).toHaveTextContent(
      "15 current · 8 risks, 3 of them blockers",
    );
    expect(headings()[0]).toBe("Current work, continued");
  });

  it("tells records not submitted yet from no records at all", () => {
    const empty = expectDefined(layoutMeetingSlides(productsOf({}))[0]);
    const { rerender } = render(<MeetingSlideView slide={empty} />);
    expect(screen.getByText("No records for this period")).toBeInTheDocument();

    const product = { ...empty.product, counters: { current: 2, risks: 0, blockers: 0 } };
    rerender(<MeetingSlideView slide={{ ...empty, product }} />);
    expect(
      screen.getByText("Records appear once the reporter submits the section"),
    ).toBeInTheDocument();
    expect(screen.queryByText("No records for this period")).not.toBeInTheDocument();
  });

  it("omits the blocker part at zero", () => {
    const empty = expectDefined(layoutMeetingSlides(productsOf({}))[0]);
    const product = { ...portal().product, counters: { current: 0, risks: 1, blockers: 0 } };
    render(<MeetingSlideView slide={{ ...empty, key: "empty:1", product }} />);

    expect(screen.getByTestId("slide-counts")).toHaveTextContent("0 current · 1 risk");
    expect(screen.getByTestId("slide-counts")).not.toHaveTextContent("blocker");
    expect(screen.queryByRole("heading", { level: 3 })).not.toBeInTheDocument();
  });
});
