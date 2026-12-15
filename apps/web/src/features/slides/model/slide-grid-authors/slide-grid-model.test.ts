import type { ReportSectionReadModel } from "@weeklyreport/shared";
import { describe, expect, it } from "vitest";

import {
  makeActivityFixture,
  makeProjectFixture,
  makeReportSectionFixture,
  type ReportSectionFixture,
} from "../../../../test-utils/report-section-fixtures";
import type { CrossAuthorContentRow } from "../../../report-sections";
import { buildForeignRows } from "./slide-grid-foreign";
import {
  buildSlideGridModel,
  collectStageNames,
  SHARED_CARD_ID,
  SHARED_CARD_NAME,
} from "./slide-grid-model";
import type { GridProductCard, GridSubsection } from "./slide-grid-products";

type Item = ReportSectionReadModel["items"][number];
type Risk = ReportSectionReadModel["risks"][number];
type Decision = ReportSectionReadModel["decisions"][number];
type Activity = ReportSectionReadModel["activities"][number];

const project = (projectId: string, projectName: string) =>
  makeProjectFixture({ projectId, projectName, trafficLight: null });

const item = (over: Partial<Item> = {}): Item => ({
  type: "current",
  text: "own item",
  tag: "",
  workflowStatus: "in_progress",
  carriedOver: false,
  projectId: "p1",
  stageNames: ["Development"],
  ...over,
});

const risk = (over: Partial<Risk> = {}): Risk => ({
  risk: "own risk",
  impact: "",
  mitigation: "",
  severity: "at-risk",
  projectId: "p1",
  stageNames: ["Development"],
  ...over,
});

const decision = (over: Partial<Decision> = {}): Decision => ({
  text: "own decision",
  owner: "",
  impact: "",
  productId: "p1",
  stageNames: ["Development"],
  ...over,
});

const activity = (over: Partial<Activity> = {}): Activity =>
  makeActivityFixture({
    activityId: "a1",
    activityName: "Портал",
    status: "yellow",
    linkedProducts: [{ productId: "p1", productName: "Alpha" }],
    ...over,
  });

const section = (over: ReportSectionFixture = {}): ReportSectionReadModel =>
  makeReportSectionFixture({
    reportSectionId: "sec-1",
    reportId: "rep-1",
    authorId: "lead-1",
    authorName: "Ильин В.П.",
    projects: [project("p1", "Alpha"), project("p2", "Beta")],
    ...over,
  });

const foreignRow = (over: Partial<CrossAuthorContentRow> = {}): CrossAuthorContentRow => ({
  authorId: "co-1",
  authorName: "Смирнова А.С.",
  authorRole: "lead",
  items: [],
  risks: [],
  decisions: [],
  ...over,
});

const cardOf = (model: ReturnType<typeof buildSlideGridModel>, id: string): GridProductCard => {
  const card = model.products.find((p) => p.id === id);
  if (!card) throw new Error(`card ${id} missing`);
  return card;
};

const productLevelOf = (card: GridProductCard): GridSubsection => {
  const sub = card.subsections.find((s) => s.kind === "product-level");
  if (!sub) throw new Error("product-level subsection missing");
  return sub;
};

describe("buildSlideGridModel — status marks and columns", () => {
  it("uses the exhaustive canonical item status map for foreign rows", () => {
    const rows = buildForeignRows([
      foreignRow({
        items: (["planned", "in_progress", "paused", "postponed", "done"] as const).map(
          (workflowStatus, index) => ({
            id: `foreign-${String(index)}`,
            projectId: "p1",
            type: "current",
            text: workflowStatus,
            workflowStatus,
            stageNames: [],
          }),
        ),
      }),
    ]);

    expect(rows.map(({ row }) => [row.text, row.tone, row.hoverLabel])).toEqual([
      ["planned", "neutral", "Planned"],
      ["in_progress", "neutral", "In progress"],
      ["paused", "paused", "Paused"],
      ["postponed", "postponed", "Postponed"],
      ["done", "completed", "Completed"],
    ]);
  });

  it("marks done items and plays risk severity via row highlight", () => {
    const model = buildSlideGridModel({
      section: section({
        items: [
          item({ text: "done", workflowStatus: "done" }),
          item({ text: "paused", workflowStatus: "paused" }),
          item({
            text: "planned",
            type: "next",
            workflowStatus: "postponed",
          }),
        ],
        risks: [risk({ risk: "plain risk" }), risk({ risk: "hard blocker", severity: "blocked" })],
        decisions: [decision()],
      }),
    });
    const cols = productLevelOf(cardOf(model, "p1")).columns;
    // The frame tone IS the status: expected states stay neutral.
    expect(cols.current.map((r) => r.tone)).toEqual(["completed", "paused"]);
    expect(cols.next.map((r) => r.tone)).toEqual(["postponed"]);
    expect(cols.risks.map((r) => r.tone)).toEqual(["at-risk", "blocked"]);
    expect(cols.decisions.map((r) => r.tone)).toEqual(["note"]);
  });

  it("projects supplied risk and decision prose into read-only row details", () => {
    const model = buildSlideGridModel({
      section: section({
        risks: [
          risk({
            risk: "Release dependency",
            impact: "  Customer rollout pauses  ",
            mitigation: "  Escalate to the platform lead  ",
          }),
        ],
        decisions: [
          decision({
            text: "Keep the current rollout window",
            impact: "  Support retains a stable handoff  ",
          }),
          decision({ text: "No supporting prose", impact: " ".repeat(3) }),
        ],
      }),
    });
    const cols = productLevelOf(cardOf(model, "p1")).columns;

    expect(cols.risks[0]?.details).toEqual([
      { label: "Impact", text: "Customer rollout pauses" },
      { label: "Mitigation", text: "Escalate to the platform lead" },
    ]);
    expect(cols.decisions[0]?.details).toEqual([
      { label: "Impact", text: "Support retains a stable handoff" },
    ]);
    expect(cols.decisions[1]?.details).toBeUndefined();
  });

  it("preserves supplied supporting prose on foreign rows", () => {
    const rows = buildForeignRows([
      foreignRow({
        risks: [
          {
            id: "foreign-risk",
            projectId: "p1",
            risk: "Shared dependency",
            impact: "Delivery pauses",
            mitigation: "Use the fallback",
            severity: "at-risk",
            stageNames: [],
          },
        ],
        decisions: [
          {
            id: "foreign-decision",
            productId: "p1",
            text: "Keep the fallback",
            owner: "Co-owner",
            impact: "No customer interruption",
            deadline: null,
            stageNames: [],
          },
        ],
      }),
    ]);

    expect(rows.map(({ row }) => row.details)).toEqual([
      [
        { label: "Impact", text: "Delivery pauses" },
        { label: "Mitigation", text: "Use the fallback" },
      ],
      [{ label: "Impact", text: "No customer interruption" }],
    ]);
  });

  it("collects the slide's stage names once, in canonical order", () => {
    const model = buildSlideGridModel({
      section: section({
        items: [
          item({ text: "test work", stageNames: ["Testing"] }),
          item({ text: "plan work", stageNames: ["Planning", "Testing"] }),
        ],
      }),
    });
    expect(collectStageNames(model)).toEqual(["Planning", "Testing"]);
  });

  it("drops rows with empty text and counts the rest", () => {
    const model = buildSlideGridModel({
      section: section({
        items: [item(), item({ text: " ".repeat(3) })],
        risks: [risk({ risk: "" })],
      }),
    });
    expect(model.counters).toEqual({ current: 1, risks: 0, priorities: 0 });
  });

  it("adds editable refs only to own rows with stable lineage", () => {
    const model = buildSlideGridModel({
      section: section({
        items: [item({ stableId: "item-stable-1" })],
        risks: [risk({ stableId: "risk-stable-1" })],
        decisions: [decision({ stableId: "decision-stable-1" })],
      }),
      foreign: [
        foreignRow({
          items: [
            {
              id: "foreign-item-1",
              projectId: "p1",
              type: "current",
              text: "foreign item",
              workflowStatus: "in_progress",
              stageNames: ["Development"],
            },
          ],
        }),
      ],
    });
    const cols = productLevelOf(cardOf(model, "p1")).columns;
    expect(cols.current[0]?.editableRef).toEqual({
      kind: "item",
      stableId: "item-stable-1",
    });
    expect(cols.risks[0]?.editableRef).toEqual({
      kind: "risk",
      stableId: "risk-stable-1",
    });
    expect(cols.decisions[0]?.editableRef).toEqual({
      kind: "decision",
      stableId: "decision-stable-1",
    });
    expect(cols.current[1]?.editableRef).toBeUndefined();
  });
});

describe("buildSlideGridModel — sorting and author series", () => {
  it("sorts a cell by canonical stage order, stage-less rows last", () => {
    const model = buildSlideGridModel({
      section: section({
        items: [
          item({ text: "support", stageNames: ["Support"] }),
          item({ text: "no stage", stageNames: [] }),
          item({ text: "planning", stageNames: ["Planning"] }),
          item({ text: "development", stageNames: ["Development"] }),
        ],
      }),
    });
    const texts = productLevelOf(cardOf(model, "p1")).columns.current.map((r) => r.text);
    expect(texts).toEqual(["planning", "development", "support", "no stage"]);
  });

  it("keeps consecutive same-author rows in stable author order", () => {
    const foreign = foreignRow({
      items: [
        {
          id: "f1",
          projectId: "p1",
          type: "current",
          text: "foreign a",
          workflowStatus: "in_progress",
          stageNames: ["Support"],
        },
        {
          id: "f2",
          projectId: "p1",
          type: "current",
          text: "foreign b",
          workflowStatus: "in_progress",
          stageNames: ["Support"],
        },
      ],
    });
    const model = buildSlideGridModel({
      section: section({ items: [item({ stageNames: ["Support"] })] }),
      foreign: [foreign],
    });
    const rows = productLevelOf(cardOf(model, "p1")).columns.current;
    // Same stage rank → owner first, then the complete foreign series.
    expect(rows.map((row) => row.authorId)).toEqual(["lead-1", "co-1", "co-1"]);
  });

  it("keeps row authors while suppressing scope-level owner marks", () => {
    const foreign = foreignRow({
      items: [
        {
          id: "f1",
          projectId: "p1",
          type: "current",
          text: "foreign",
          workflowStatus: "in_progress",
          stageNames: ["Support"],
        },
      ],
    });
    const model = buildSlideGridModel({
      section: section({ items: [item({ stageNames: ["Support"] })] }),
      foreign: [foreign],
      showOwnerBadges: false,
    });
    const rows = productLevelOf(cardOf(model, "p1")).columns.current;

    expect(model.showOwnerMarks).toBe(false);
    expect(rows.map((row) => row.authorId)).toEqual(["lead-1", "co-1"]);
  });
});

describe("buildSlideGridModel — priority strip", () => {
  it("collects only ranked own items, ascending", () => {
    const model = buildSlideGridModel({
      section: section({
        items: [
          item({ text: "p2 item", priorityRank: 2 }),
          item({ text: "unranked" }),
          item({ text: "p1 item", priorityRank: 1, projectId: "p2" }),
        ],
      }),
    });
    expect(model.priorityStrip.map((c) => [c.rank, c.productName])).toEqual([
      [1, "Beta"],
      [2, "Alpha"],
    ]);
    expect(model.showOwnerMarks).toBe(true);
    expect(model.counters.priorities).toBe(2);
  });

  it("homes priorities for unknown products on the shared card", () => {
    const model = buildSlideGridModel({
      section: section({
        items: [
          item({
            text: "orphan priority",
            projectId: "unknown-product",
            priorityRank: 1,
          }),
        ],
      }),
    });

    expect(model.priorityStrip).toEqual([
      expect.objectContaining({
        productId: SHARED_CARD_ID,
        productName: SHARED_CARD_NAME,
      }),
    ]);
    expect(
      productLevelOf(cardOf(model, SHARED_CARD_ID)).columns.current.map((row) => row.text),
    ).toEqual(["orphan priority"]);
  });

  it("does not fabricate a positional id for an item without id or stableId", () => {
    const model = buildSlideGridModel({
      section: section({
        items: [item({ text: "ranked priority", priorityRank: 1 })],
      }),
    });

    expect(model.priorityStrip[0]?.id).toBeNull();
  });
});

describe("buildSlideGridModel — activity subsections", () => {
  it("homes a single-linked activity under its product with a status dot", () => {
    const model = buildSlideGridModel({
      section: section({
        activities: [activity({ derivedStatus: "red" })],
        items: [item({ projectId: null, activityId: "a1" })],
      }),
    });
    const card = cardOf(model, "p1");
    const sub = card.subsections.find((s) => s.kind === "project");
    expect(sub).toMatchObject({
      name: "Портал",
      note: null,
      status: "red",
      showStages: false,
    });
  });

  it("homes zero/multi-linked activities on the Shared context card", () => {
    const model = buildSlideGridModel({
      section: section({
        activities: [activity({ linkedProducts: [] })],
        items: [item({ projectId: null, activityId: "a1" })],
      }),
    });
    const shared = cardOf(model, SHARED_CARD_ID);
    expect(shared.name).toBe(SHARED_CARD_NAME);
    expect(shared.subsections.some((s) => s.kind === "project")).toBe(true);
  });

  it("renders the weekly title override instead of the catalogue name", () => {
    const model = buildSlideGridModel({
      section: section({
        activities: [activity({ titleOverride: "Weekly duty" })],
      }),
    });
    const card = cardOf(model, "p1");
    const sub = card.subsections.find((s) => s.kind === "project");
    expect(sub).toMatchObject({ name: "Weekly duty" });
  });

  it("carries an Activity description into its subsection, including no records", () => {
    const model = buildSlideGridModel({
      section: section({
        activities: [
          activity({
            titleOverride: "Weekly duty",
            note: "Coverage remains staffed",
          }),
        ],
      }),
    });
    const sub = cardOf(model, "p1").subsections.find((candidate) => candidate.kind === "project");
    expect(sub).toMatchObject({
      name: "Weekly duty",
      note: "Coverage remains staffed",
    });
  });

  it("renders a status-only activity (no records) as a project subsection", () => {
    const model = buildSlideGridModel({
      section: section({
        activities: [activity({ derivedStatus: "yellow" })],
      }),
    });
    const card = cardOf(model, "p1");
    const sub = card.subsections.find((s) => s.kind === "project");
    expect(sub).toMatchObject({ name: "Портал", status: "yellow" });
    expect(sub?.columns).toEqual({
      current: [],
      next: [],
      risks: [],
      decisions: [],
    });
    expect(card.noData).toBe(false);
  });

  it("lets an at-risk activity raise the worst status above a green product", () => {
    const model = buildSlideGridModel({
      section: section({
        activities: [activity({ derivedStatus: "red" })],
      }),
      productStatuses: new Map([["p1", "green"]]),
    });
    expect(model.worstStatus).toBe("red");
  });

  it("keeps a product without updates or status collapsed", () => {
    const model = buildSlideGridModel({
      section: section({
        activities: [activity()],
        items: [item({ projectId: null, activityId: "a1" })],
      }),
    });
    expect(cardOf(model, "p2")).toMatchObject({ status: null, noData: true });
  });

  it("sorts multiple activity subsections under the same product by name", () => {
    const model = buildSlideGridModel({
      section: section({
        activities: [
          activity({
            activityId: "a-zebra",
            activityName: "Zebra work",
            derivedStatus: "green",
          }),
          activity({
            activityId: "a-apple",
            activityName: "Apple work",
            derivedStatus: "green",
          }),
        ],
      }),
    });
    const names = cardOf(model, "p1")
      .subsections.filter((s) => s.kind === "project")
      .map((s) => s.name);
    expect(names).toEqual(["Apple work", "Zebra work"]);
  });

  it("renders a record-only activity (known via activityCells but absent from section.activities) under the Shared card", () => {
    const model = buildSlideGridModel({
      section: section({
        // No `activities` entry for "ghost-activity" — only a record referencing it.
        items: [
          item({
            projectId: null,
            activityId: "ghost-activity",
            text: "orphan",
          }),
        ],
      }),
    });
    const shared = cardOf(model, SHARED_CARD_ID);
    const ghost = shared.subsections.find((s) => s.kind === "project" && s.id === "ghost-activity");
    expect(ghost).toMatchObject({ name: "Activity", status: null });
    expect(ghost?.columns.current.map((r) => r.text)).toEqual(["orphan"]);
  });

  it("shows the Shared context card for a status-only unlinked activity", () => {
    const model = buildSlideGridModel({
      section: section({
        activities: [activity({ linkedProducts: [] })],
      }),
    });
    const shared = cardOf(model, SHARED_CARD_ID);
    expect(shared.noData).toBe(false);
    expect(shared.subsections.some((s) => s.kind === "project")).toBe(true);
  });

  it("omits the Shared context card when nothing lands on it", () => {
    const model = buildSlideGridModel({
      section: section({ items: [item()] }),
    });
    expect(model.products.some((p) => p.id === SHARED_CARD_ID)).toBe(false);
  });
});

describe("buildSlideGridModel — authors and header stats", () => {
  it("builds the legend roster: owner first, foreign by name, initials derived", () => {
    const model = buildSlideGridModel({
      section: section(),
      foreign: [foreignRow({ authorId: "co-2", authorName: "Петров М.К." }), foreignRow()],
    });
    expect(model.authors.map((a) => [a.initials, a.colorIndex, a.isOwner])).toEqual([
      ["ИВ", 0, true],
      ["ПМ", 1, false],
      ["СА", 2, false],
    ]);
  });

  it("carries every author's role into the roster, foreign included", () => {
    const model = buildSlideGridModel({
      section: section(),
      foreign: [
        foreignRow({ authorId: "co-2", authorRole: "lead" }),
        foreignRow({ authorId: "co-3", authorName: "Юдина Т.Т." }),
      ],
    });
    expect(model.authors.map((a) => [a.isOwner, a.role])).toEqual([
      [true, "lead"],
      [false, "lead"],
      [false, "lead"],
    ]);
  });

  it("keeps a record-less product with a derived status out of no-data copy", () => {
    const model = buildSlideGridModel({
      section: section({ items: [item()] }),
      productStatuses: new Map([
        ["p1", "red"],
        ["p2", "green"],
      ]),
    });
    expect(model.worstStatus).toBe("red");
    expect(cardOf(model, "p2")).toMatchObject({
      status: "green",
      noData: false,
    });
    expect(model.onTrack).toEqual({ on: 1, total: 2 });
  });

  it("drops foreign rows on products the deck does not show", () => {
    const model = buildSlideGridModel({
      section: section(),
      foreign: [
        foreignRow({
          items: [
            {
              id: "f9",
              projectId: "unknown",
              type: "current",
              text: "lost",
              workflowStatus: "in_progress",
              stageNames: ["Development"],
            },
          ],
        }),
      ],
    });
    expect(model.counters.current).toBe(0);
  });
});
