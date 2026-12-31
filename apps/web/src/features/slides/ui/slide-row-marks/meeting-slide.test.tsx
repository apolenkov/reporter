// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { expectDefined } from "../../../../test-utils/expect-defined";
import { makeReportSectionFixture } from "../../../../test-utils/report-section-fixtures";
import { buildActivitySlideModel } from "../../model/activity-slide-model";
import {
  PLATFORM,
  portalProduct,
  productsOf,
} from "../../model/product-scope/meeting-slide.fixtures";
import {
  layoutMeetingSlides,
  type MeetingSlide,
} from "../../model/product-scope/meeting-slide-layout";
import { meetingProducts } from "../../model/product-scope/meeting-slide-products";
import { buildSectionSlideModel } from "../../model/section-slide-model/section-slide-model";
import { MeetingSlideView } from "./meeting-slide";

const portal = () => expectDefined(layoutMeetingSlides([portalProduct()])[0]);

function activitySlide(itemCount = 0, riskCount = 0): MeetingSlide {
  const [product] = meetingProducts(
    buildActivitySlideModel({
      leadId: "lead-1",
      leadName: "Липов Виктор",
      reportId: "report-1",
      reportSectionId: null,
      status: "draft",
      submittedAt: null,
      itemCount,
      riskCount,
      decisionCount: 0,
      priorityCount: 0,
    } as Parameters<typeof buildActivitySlideModel>[0]),
    "lead",
  );
  if (!product) throw new Error("expected a fallback product");
  return expectDefined(layoutMeetingSlides([product])[0]);
}

const headings = () =>
  screen.getAllByRole("heading", { level: 3 }).map((heading) => heading.textContent);

describe("MeetingSlideView", () => {
  it("uses the same scalable vertical space within and between stacked columns", () => {
    render(<MeetingSlideView slide={portal()} />);
    const columns = screen.getAllByTestId("slide-column");
    expect(columns).toHaveLength(3);
    const stack = columns[0]?.parentElement;
    expect(stack).toHaveClass("@5xl:flex-row");
    expect(stack?.style.columnGap).toBeTruthy();
    for (const node of [stack, ...columns]) {
      expect(node?.style.rowGap).toBe("max(1rem, 1.25em)");
    }
  });

  it("keeps all rows when switching between weekly columns and the meeting view", () => {
    const slide = portal();
    const { rerender, container } = render(<MeetingSlideView slide={slide} weekly />);
    const records = () =>
      [...container.querySelectorAll<HTMLElement>("[data-record-id]")]
        .map((row) => expectDefined(row.dataset.recordId))
        .toSorted((a, b) => a.localeCompare(b));
    const weekly = records();
    expect(weekly.length).toBeGreaterThan(0);
    expect(headings()).toEqual(["This week", "Blockers and risks", "Next week", "Decisions"]);
    rerender(<MeetingSlideView slide={slide} />);
    expect(headings()).toEqual(["Blockers and risks", "Current work", "Next plans", "Decisions"]);
    expect(records()).toEqual(weekly);
  });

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
    expect(row).toHaveTextContent("Priority");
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
    const empty = activitySlide();
    const { rerender } = render(<MeetingSlideView slide={empty} />);
    expect(screen.getByText("No records for this period")).toBeInTheDocument();

    rerender(<MeetingSlideView slide={activitySlide(2)} />);
    expect(
      screen.getByText("Records appear once the reporter submits the section"),
    ).toBeInTheDocument();
    expect(screen.queryByText("No records for this period")).not.toBeInTheDocument();
  });

  it("omits the blocker part at zero", () => {
    const empty = activitySlide(0, 1);
    const product = { ...empty.product, counters: { current: 0, risks: 1, blockers: 0 } };
    render(<MeetingSlideView slide={{ ...empty, product }} />);

    expect(screen.getByTestId("slide-counts")).toHaveTextContent("0 current · 1 risk");
    expect(screen.getByTestId("slide-counts")).not.toHaveTextContent("blocker");
    expect(screen.queryByRole("heading", { level: 3 })).not.toBeInTheDocument();
  });

  it("lists products without records on the closing slide", () => {
    const section = makeReportSectionFixture({
      projects: [
        { projectId: "p1", projectName: "Каталог товаров", trafficLight: null },
        { projectId: "p2", projectName: "Учёт ресурсов", trafficLight: null },
      ],
    });
    const products = meetingProducts(
      buildSectionSlideModel(section, { locale: "ru" }),
      "product",
      "ru",
    );
    render(<MeetingSlideView slide={expectDefined(layoutMeetingSlides(products)[0])} />);

    expect(
      screen.getByRole("heading", { level: 2, name: "No records this week" }),
    ).toBeInTheDocument();
    expect(screen.getByText("2 objects")).toBeInTheDocument();
    expect(screen.getAllByTestId("no-records-product").map((row) => row.textContent)).toEqual([
      "– Каталог товаровNo status",
      "– Учёт ресурсовNo status",
    ]);
  });

  it("names the lead on the closing slide so two leads' same-named products differ", () => {
    const emptySection = (reportSectionId: string, authorName: string) =>
      makeReportSectionFixture({
        reportSectionId,
        authorId: reportSectionId,
        authorName,
        projects: [{ projectId: "p1", projectName: "Каталог товаров", trafficLight: null }],
      });
    const products = [
      emptySection("section-a", "Иванова Алиса Петровна"),
      emptySection("section-b", "Петров Пётр Петрович"),
    ]
      .map((section) => buildSectionSlideModel(section, { locale: "ru" }))
      .flatMap((slide) => meetingProducts(slide, "lead", "ru"));
    render(<MeetingSlideView slide={expectDefined(layoutMeetingSlides(products)[0])} />);

    const rows = screen.getAllByTestId("no-records-product").map((row) => row.textContent);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toContain("Иванова А.П.");
    expect(rows[1]).toContain("Петров П.П.");
  });
});
