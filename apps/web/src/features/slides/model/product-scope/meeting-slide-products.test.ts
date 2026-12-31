import { describe, expect, it } from "vitest";

import {
  makeActivityFixture,
  makeReportSectionFixture,
} from "../../../../test-utils/report-section-fixtures";
import { buildActivitySlideModel } from "../activity-slide-model";
import { buildProductScopedSlides } from "../product-scoped-slides";
import { buildSectionSlideModel } from "../section-slide-model/section-slide-model";
import { PORTAL, productsOf, sectionsOf } from "./meeting-slide.fixtures";
import { layoutMeetingSlides } from "./meeting-slide-layout";
import { meetingProducts } from "./meeting-slide-products";

const risk = (text: string, severity: "blocked" | "at-risk") => ({
  risk: text,
  impact: " срыв срока ",
  mitigation: " замена ",
  severity,
  stageNames: ["Planning"],
  projectId: "p1",
});

const item = (text: string, priorityRank?: number) => ({
  type: "current" as const,
  text,
  tag: "",
  workflowStatus: "in_progress" as const,
  carriedOver: false,
  projectId: "p1",
  ...(priorityRank === undefined ? {} : { priorityRank }),
});

const section = () =>
  makeReportSectionFixture({
    authorName: "Ильин Василий Петрович",
    projects: [{ projectId: "p1", projectName: "Портал", trafficLight: "green" }],
    risks: [risk("риск", "at-risk"), risk("блокер", "blocked")],
    items: [item("без ранга"), item("второй", 2), item("первый", 1)],
    activities: [
      makeActivityFixture({
        activityId: "a1",
        activityName: "Интеграции",
        status: "yellow",
        derivedStatus: "yellow",
        note: "ждём доступ",
        linkedProducts: [{ productId: "p1", productName: "Портал" }],
      }),
      makeActivityFixture({
        activityId: "a2",
        activityName: "Поддержка",
        status: "green",
        linkedProducts: [{ productId: "p1", productName: "Портал" }],
      }),
    ],
  });

const onlyProduct = (scope: "lead" | "product") => {
  const [product] = meetingProducts(
    buildSectionSlideModel(section(), { locale: "ru" }),
    scope,
    "ru",
  );
  if (!product) throw new Error("expected a product");
  return product;
};

describe("meetingProducts", () => {
  it.each(["lead", "product"] as const)(
    "preserves five consecutive records on a %s slide",
    (scope) => {
      const entries = Array.from({ length: 5 }, (_, i) => ({
        ...item(`Saved entry ${String(i + 1)}`),
        id: String(10 - i),
        stableId: `01900000-0000-700${String(i)}-8000-000000000001`,
        stageNames: ["Build"],
      }));
      const model = buildSectionSlideModel({ ...section(), items: entries }, { locale: "en" });
      const [product] = meetingProducts(model, scope, "en");
      expect(product?.current.map((row) => row.text)).toEqual(entries.map((row) => row.text));
    },
  );

  it("puts blockers first and ranked work before the rest", () => {
    const product = onlyProduct("product");

    expect(product.risks.map(({ text }) => text)).toEqual(["блокер", "риск"]);
    expect(product.current.map(({ text, rank }) => [text, rank])).toEqual([
      ["первый", 1],
      ["второй", 2],
      ["без ранга", null],
    ]);
  });

  it("labels the impact and keeps the mitigation and the short author name", () => {
    expect(onlyProduct("product").risks[0]).toMatchObject({
      author: "Ильин В.П.",
      impact: "срыв срока",
      impactLine: "Влияние: срыв срока",
      mitigation: "замена",
    });
  });

  it("does not repeat the impact label already supplied by the author", () => {
    const impact = "Влияние: задержка";
    const risks = [{ ...risk("блокер", "blocked"), impact }];
    const model = buildSectionSlideModel({ ...section(), risks }, { locale: "ru" });
    const [product] = meetingProducts(model, "product", "ru");
    expect(product?.risks[0]).toMatchObject({ impact, impactLine: impact });
  });

  it("takes the worst status and counts the whole product", () => {
    expect(onlyProduct("product")).toMatchObject({
      status: "red",
      counters: { current: 3, risks: 2, blockers: 1 },
    });
  });

  it("distinguishes a blocked activity from a product risk", () => {
    const source = section();
    const model = buildSectionSlideModel({
      ...source,
      risks: [risk("Delay", "at-risk")],
      activities: [
        makeActivityFixture({
          status: "red",
          derivedStatus: "red",
          linkedProducts: [{ productId: "p1", productName: "Portal" }],
        }),
      ],
    });
    expect(meetingProducts(model, "product", "en")[0]).toMatchObject({
      status: "red",
      statusScope: "directions",
    });
  });

  it("lists every direction and lines up only the alarming ones", () => {
    const product = onlyProduct("product");

    expect(product.directions.map(({ name }) => name)).toEqual(["Интеграции", "Поддержка"]);
    expect(product.lines).toMatchObject([{ name: "Интеграции", tail: "под риском: ждём доступ" }]);
  });

  it("names the lead only in the leads scope", () => {
    expect(onlyProduct("lead").owner).toBe("Ильин В.П.");
    expect(onlyProduct("product").owner).toBeNull();
  });

  it.each([
    ["red", "blocked", 0],
    ["red", "at-risk", 1],
    ["yellow", "at-risk", 0],
  ] as const)("a %s mark beside a %s risk leaves %i notes", (mark, severity, notes) => {
    const marked = makeReportSectionFixture({
      projects: [{ projectId: "p1", projectName: "Портал", trafficLight: "green" }],
      risks: [risk("причина", severity)],
    });
    const model = buildSectionSlideModel(marked, {
      productStatus: { status: "red", unbackedMark: mark },
      locale: "ru",
    });
    const [product] = meetingProducts(model, "product", "ru");
    expect(product?.lines.filter(({ name }) => name === "")).toHaveLength(notes);
  });

  it("separates the risk status from a worse unsupported mark", () => {
    const model = buildSectionSlideModel(
      { ...section(), risks: [risk("Delay", "at-risk")], activities: [] },
      { productStatus: { status: "yellow", unbackedMark: "red" } },
    );
    expect(meetingProducts(model, "lead", "en")[0]).toMatchObject({
      status: "yellow",
      statusScope: "risks",
      lines: [{ status: "red" }],
    });
  });

  it("keeps the note of a mark that no risk explains", () => {
    const marked = makeReportSectionFixture({
      projects: [{ projectId: "p1", projectName: "Портал", trafficLight: "red" }],
    });

    const [product] = meetingProducts(
      buildSectionSlideModel(marked, {
        productStatus: { status: "red", unbackedMark: "red" },
        locale: "ru",
      }),
      "product",
      "ru",
    );

    expect(product?.lines).toMatchObject([{ name: "", status: "red" }]);
    expect(product?.lines[0]?.tail).not.toBe("");
  });

  it("never ranks a co-owner's record", () => {
    const slide = buildSectionSlideModel(section(), {
      foreign: [
        {
          authorId: "co-1",
          authorName: "Липов Виктор",
          authorRole: "lead",
          items: [
            {
              id: "foreign-1",
              projectId: "p1",
              type: "current",
              text: "чужая работа",
              workflowStatus: "in_progress",
              stageNames: [],
            },
          ],
          risks: [],
          decisions: [],
        },
      ],
    });

    const [product] = meetingProducts(slide, "product", "en");

    expect(product?.current.find(({ id }) => id === "foreign-1")).toMatchObject({
      author: "Липов В.",
      rank: null,
    });
  });

  it("gives an activity fallback slide its title and no records", () => {
    const slide = buildActivitySlideModel({
      leadId: "lead-1",
      leadName: "Липов Виктор",
      reportId: "report-1",
      reportSectionId: null,
      status: "draft",
      submittedAt: null,
      itemCount: 2,
      riskCount: 0,
      decisionCount: 0,
      priorityCount: 0,
    } as Parameters<typeof buildActivitySlideModel>[0]);

    expect(meetingProducts(slide, "lead")).toMatchObject([
      { title: "Липов В.", owner: null, risks: [], current: [], counters: { current: 2 } },
    ]);
  });

  it("gives every record of the picture one place", () => {
    const [product] = productsOf(PORTAL);

    expect(sectionsOf(PORTAL)).toHaveLength(5);
    expect(product?.counters).toEqual({ current: 8, risks: 4, blockers: 2 });
    expect([product?.next.length, product?.decisions.length]).toEqual([4, 6]);
  });
});

it.each([
  ["Weekly update", true],
  ["", false],
  [" \t", false],
  ["\u200B", false],
] as const)(
  "routes an unstaged weekly note through weeklyNotes without polluting lines (%j)",
  (note, visible) => {
    const source = makeReportSectionFixture({
      projects: [{ projectId: "p1", projectName: "Portal", trafficLight: null, note }],
    });
    const expectedBlocks = visible ? ["current"] : [];
    const expectedNotes = visible ? [note.trim()] : [];
    for (const slide of [buildSectionSlideModel(source), ...buildProductScopedSlides([source])]) {
      const products = meetingProducts(slide, "product");
      const [product] = products;
      const blocks = layoutMeetingSlides(products).flatMap((page) =>
        page.columns.flatMap((column) => column.blocks),
      );
      expect(blocks.map((block) => block.kind)).toEqual(expectedBlocks);
      expect(product?.weeklyNotes?.map((line) => line.tail) ?? []).toEqual(expectedNotes);
      expect(product?.lines).toEqual([]);
      expect(product?.current).toEqual([]);
    }
  },
);

it("preserves weekly notes from multiple leads without overwriting the first", () => {
  const first = makeReportSectionFixture({
    reportSectionId: "s1",
    authorId: "lead-1",
    authorName: "Alice",
    projects: [{ projectId: "p1", projectName: "Portal", trafficLight: null, note: "Note A" }],
  });
  const second = makeReportSectionFixture({
    reportSectionId: "s2",
    authorId: "lead-2",
    authorName: "Bob",
    projects: [{ projectId: "p1", projectName: "Portal", trafficLight: null, note: "Note B" }],
  });
  const [slide] = buildProductScopedSlides([first, second]);
  const [product] = slide ? meetingProducts(slide, "product") : [];
  expect(product?.weeklyNotes?.map((line) => line.tail)).toEqual(["Note A · Note B"]);
});

it("keeps lead and product slide projections aligned for stageSet and titleOverride", () => {
  const staged = makeReportSectionFixture({
    projects: [
      {
        projectId: "p-staged",
        projectName: "Operations",
        titleOverride: "On call",
        note: "Hidden when stageSet is non-empty",
        trafficLight: null,
        stageSet: [{ stageId: "s1", stageName: "Dev", sortOrder: 1 }],
        ownedStages: [],
      },
      {
        projectId: "p-renamed",
        projectName: "Operations",
        titleOverride: "On call",
        note: "Visible override note",
        trafficLight: null,
        stageSet: [],
        ownedStages: [],
      },
    ],
  });
  const leadProducts = meetingProducts(buildSectionSlideModel(staged), "product");
  const scopedProducts = buildProductScopedSlides([staged]).flatMap((slide) =>
    meetingProducts(slide, "product"),
  );
  const summary = (list: typeof leadProducts) =>
    list.map((p) => ({
      title: p.title,
      notes: p.weeklyNotes?.map((n) => n.tail) ?? [],
    }));
  expect(summary(scopedProducts)).toEqual(summary(leadProducts));
});
