import { describe, expect, it } from "vitest";

import { makeReportSectionFixture } from "../../../../test-utils/report-section-fixtures";
import { buildActivitySlideModel } from "../activity-slide-model";
import { buildSectionSlideModel } from "../section-slide-model/section-slide-model";
import { meetingColumnHeight, meetingSlideRoom } from "./meeting-column-height";
import { PLATFORM, portalProduct, productsOf, type RecordSet } from "./meeting-slide.fixtures";
import { draftColumns } from "./meeting-slide-columns";
import { layoutMeetingSlides, type MeetingSlide } from "./meeting-slide-layout";
import { type MeetingProduct, meetingProducts } from "./meeting-slide-products";

const blocksOf = (slide: MeetingSlide | undefined) =>
  (slide?.columns ?? []).flatMap((column) => column.blocks);

// "kind:count" per column, stacked lists joined by "+".
const shape = (slide: MeetingSlide | undefined) =>
  slide?.columns.map((column) =>
    column.blocks.map(({ kind, records }) => `${kind}:${String(records.length)}`).join("+"),
  );

const recordIds = (slides: readonly MeetingSlide[]) =>
  slides
    .flatMap(blocksOf)
    .flatMap((block) => [...block.records, ...block.directions])
    .map((entry) => entry.id);

const sourceIds = ({ risks, lines, current, next, decisions }: MeetingProduct) =>
  [...risks, ...lines, ...current, ...next, ...decisions].map((entry) => entry.id);

const platform = (): MeetingProduct => {
  const [product] = productsOf(PLATFORM);
  if (!product) throw new Error("expected the platform product");
  return product;
};

const many = <Row>(count: number, row: (index: number) => Row): Row[] =>
  Array.from({ length: count }, (_, index) => row(index));

const LONG = "Очень длинное описание записи без сокращений ".repeat(12).slice(0, 500);

const riskRows = (count: number, text: string, impact: string) =>
  many(count, (index) => ["lipov", `${String(index)} ${text}`, impact] as const);
const workRows = (count: number, text: string) =>
  many(count, (index) => ["ilyin", 0, `${String(index)} ${text}`] as const);
const plainRows = (count: number, text: string) =>
  many(count, (index) => ["sirenev", `${String(index)} ${text}`] as const);

const SETS: readonly (readonly [string, RecordSet])[] = [
  ["few records", { current: workRows(1, "работа"), decisions: plainRows(1, "решение") }],
  [
    "many records",
    {
      risks: riskRows(9, "риск", "срыв"),
      current: workRows(60, "работа над задачей"),
      next: plainRows(30, "план"),
      decisions: plainRows(30, "решение"),
    },
  ],
  [
    "records of 500 and 500 characters",
    {
      blockers: riskRows(5, LONG, LONG),
      current: workRows(6, LONG),
      next: plainRows(4, LONG),
      decisions: plainRows(4, LONG),
    },
  ],
  ["risks only", { risks: riskRows(40, "риск поставки", "сдвиг срока") }],
  ["no risks", { current: workRows(20, "работа"), next: plainRows(2, "план") }],
  ["one long list", { next: plainRows(45, "следующий шаг") }],
  ["risks and plans", { risks: riskRows(2, "риск", ""), next: plainRows(20, "план") }],
  [
    "a record taller than a column",
    { risks: riskRows(1, LONG.repeat(3), LONG), current: workRows(1, LONG.repeat(3)) },
  ],
  ["no records", {}],
];

describe("layoutMeetingSlides", () => {
  it("reserves the full list gap at the narrowest side-by-side scale", () => {
    const [product] = productsOf({
      risks: riskRows(1, "риск", ""),
      current: workRows(1, "дело"),
      next: plainRows(1, "план"),
      decisions: plainRows(1, "выбор"),
    });
    if (!product) throw new Error("expected a product");
    // Two headings, two single lines and 1rem at the 64rem container breakpoint.
    const room = 2 * (34 + 23.4) + 1440 / 64;
    const last = (height: number) =>
      draftColumns(product, height)
        .at(-1)
        ?.map(({ kind }) => kind);
    expect(last(room - 1)).toEqual(["next"]);
    expect(last(room)).toEqual(["next", "decisions"]);
    const column = layoutMeetingSlides([product])[0]?.columns.at(-1);
    if (!column) throw new Error("expected the paired column");
    expect(meetingColumnHeight(column)).toBeCloseTo(room);
  });

  it("fits the first product of the picture on one slide", () => {
    const slides = layoutMeetingSlides([portalProduct()]);

    expect(slides).toHaveLength(1);
    expect(shape(slides[0])).toEqual(["risks:4", "current:8", "next:4+decisions:6"]);
    expect(slides[0]?.columns.map(({ width }) => width)).toEqual([450, 458, 420]);
  });

  it("splits the second product of the picture as drawn", () => {
    const slides = layoutMeetingSlides([platform()]);

    expect(slides.map(shape)).toEqual([
      ["risks:4", "risks:4", "current:8"],
      ["current:7", "next:5", "decisions:4"],
    ]);
    expect(slides.map(({ part, partTotal }) => [part, partTotal])).toEqual([
      [1, 2],
      [2, 2],
    ]);
    expect(blocksOf(slides[0]).map(({ flowed }) => flowed)).toEqual([false, true, false]);
    expect(blocksOf(slides[1]).map(({ continued }) => continued)).toEqual([true, false, false]);
  });

  it("fills three columns with risks alone and continues them on the next slide", () => {
    const [product] = productsOf({
      risks: riskRows(30, "риск поставки", "сдвиг"),
      current: workRows(2, "работа"),
    });
    if (!product) throw new Error("expected a product");

    const slides = layoutMeetingSlides([product]);

    expect(blocksOf(slides[0]).map(({ kind }) => kind)).toEqual(["risks", "risks", "risks"]);
    expect(blocksOf(slides[1])[0]).toMatchObject({ kind: "risks", continued: true });
  });

  it.each(SETS)("places every record of %s exactly once", (_, set) => {
    const products = productsOf(set);
    const slides = layoutMeetingSlides(products);

    expect(recordIds(slides).toSorted()).toEqual(products.flatMap(sourceIds).toSorted());
    expect(new Set(recordIds(slides)).size).toBe(recordIds(slides).length);
    expect(new Set(slides.map(({ key }) => key)).size).toBe(slides.length);
  });

  it.each(SETS)("keeps every column of %s within the slide", (_, set) => {
    const slides = layoutMeetingSlides(productsOf(set));
    const overflow = slides.flatMap(({ product, columns }) =>
      columns.filter((column) => meetingColumnHeight(column) > meetingSlideRoom(product)),
    );

    expect(overflow).toEqual([]);
  });

  it("keeps the columns of the picture within the slide", () => {
    const slides = layoutMeetingSlides([portalProduct(), platform()]);
    const heights = slides.flatMap(({ columns }) => columns.map(meetingColumnHeight));

    expect(Math.max(...heights)).toBeLessThanOrEqual(666);
  });

  it("stretches only the columns that are nearly full", () => {
    const stretched = (slides: readonly MeetingSlide[]) =>
      slides.flatMap(({ columns }) => columns.map((column) => column.stretched));

    expect(stretched(layoutMeetingSlides([portalProduct()]))).toEqual([true, true, true]);
    expect(
      stretched(
        layoutMeetingSlides(
          productsOf({ risks: riskRows(1, "риск", ""), decisions: plainRows(1, "решение") }),
        ),
      ),
    ).toEqual([false, false]);
  });

  it("closes with one slide for a product without records", () => {
    const [product] = productsOf({});
    if (!product) throw new Error("expected a product");

    expect(layoutMeetingSlides([product])).toMatchObject([
      { key: "empty-products", part: 1, partTotal: 1, columns: [], noRecords: [product] },
    ]);
  });

  it("returns the same slides for the same input", () => {
    expect(layoutMeetingSlides([platform()])).toEqual(layoutMeetingSlides([platform()]));
  });
});

function productSection(
  projects: readonly { readonly projectId: string; readonly projectName: string }[],
) {
  return buildSectionSlideModel(
    makeReportSectionFixture({
      projects: projects.map((project) => ({ ...project, trafficLight: null })),
    }),
    { locale: "ru" },
  );
}

function emptyProducts(names: readonly string[]): readonly MeetingProduct[] {
  const projects = names.map((projectName, index) => ({
    projectId: `p${String(index + 1)}`,
    projectName,
  }));
  return meetingProducts(productSection(projects), "product", "ru");
}

describe("layoutMeetingSlides — products without records", () => {
  it("adds no closing slide when no product is empty", () => {
    const slides = layoutMeetingSlides([portalProduct()]);

    expect(slides.map(({ noRecords }) => noRecords)).toEqual([undefined]);
  });

  it("puts one empty product on the closing slide after the record slides", () => {
    const empty = emptyProducts(["Учёт ресурсов"]);
    const slides = layoutMeetingSlides([portalProduct(), ...empty]);

    expect(slides.at(-1)).toMatchObject({
      key: "empty-products",
      columns: [],
      noRecords: empty,
    });
    expect(slides.slice(0, -1).every(({ noRecords }) => noRecords === undefined)).toBe(true);
  });

  it("makes the closing slide the whole deck when every product is empty", () => {
    const empty = emptyProducts(["Каталог товаров", "Учёт ресурсов"]);
    const slides = layoutMeetingSlides(empty);

    expect(slides).toHaveLength(1);
    expect(slides[0]?.noRecords?.map(({ title }) => title)).toEqual([
      "Каталог товаров",
      "Учёт ресурсов",
    ]);
  });

  it("keeps an activity fallback slide out of the empty products list", () => {
    const fallback = meetingProducts(
      buildActivitySlideModel({
        leadId: "lead-1",
        leadName: "Липов Виктор",
        reportId: "report-1",
        reportSectionId: null,
        status: "draft",
        submittedAt: null,
        itemCount: 0,
        riskCount: 0,
        decisionCount: 0,
        priorityCount: 0,
      } as Parameters<typeof buildActivitySlideModel>[0]),
      "lead",
      "ru",
    );
    const slides = layoutMeetingSlides(fallback);

    expect(slides).toHaveLength(1);
    expect(slides[0]?.noRecords).toBeUndefined();
    expect(slides[0]?.product.fallback).toBe(true);
  });

  it("places unstaged weekly notes on current slides without counting them as records", () => {
    const model = buildSectionSlideModel(
      makeReportSectionFixture({
        projects: [
          {
            projectId: "w1",
            projectName: "Operations",
            titleOverride: "  On call  ",
            note: "First note",
            stageSet: [],
            ownedStages: [],
            trafficLight: null,
          },
          {
            projectId: "w2",
            projectName: "Operations",
            titleOverride: " ".repeat(3),
            note: "Second note",
            stageSet: [],
            ownedStages: [],
            trafficLight: null,
          },
          {
            projectId: "w3",
            projectName: "Quiet",
            note: " ".repeat(3),
            stageSet: [],
            ownedStages: [],
            trafficLight: null,
          },
        ],
        items: [
          {
            projectId: "w1",
            type: "current",
            text: "Shift handoff",
            tag: "ops",
            workflowStatus: "in_progress",
            carriedOver: false,
            stageNames: [],
          },
        ],
      }),
    );

    const products = meetingProducts(model, "lead");
    const pages = layoutMeetingSlides(products);
    expect(pages.slice(0, 2).map((page) => page.product.title)).toEqual(["On call", "Operations"]);
    expect(pages.at(-1)?.noRecords?.map((product) => product.title)).toEqual(["Quiet"]);
    const blocks = pages.flatMap((page) => page.columns.flatMap((column) => column.blocks));
    expect(
      blocks.flatMap((block) => block.directions.map((line) => [block.kind, line.tail])),
    ).toEqual([
      ["current", "First note"],
      ["current", "Second note"],
    ]);
    expect(products.map((product) => product.counters.current)).toEqual([1, 0, 0]);
  });
});
