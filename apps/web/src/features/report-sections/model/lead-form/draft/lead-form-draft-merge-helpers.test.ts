import { describe, expect, it } from "vitest";

import { mapLeadProducts } from "../../item-status/lead-form-periods-products";
import { sectionToDraftPayload } from "../../lead-form-2/lead-section-draft-payload";
import type {
  DecisionEntry,
  KanbanItem,
  Product,
  RiskEntry,
} from "../../status-overview-next-step/types";
import {
  mergeActivityStatusDraft,
  mergeDecisionDraft,
  mergeItemsDraft,
  mergeProductDraft,
  mergeRiskDraft,
  patchDraftItem,
} from "./lead-form-draft-merge-helpers";
import {
  ACTIVITY_ID,
  ACTIVITY_ITEM_ID,
  CURRENT_ITEM_ID,
  DECISION_ID,
  makeDraftMergeSection,
  PROJECT_ID,
  RISK_ID,
} from "./lead-form-draft-merge-test-fixtures";

describe("lead form draft merge helpers", () => {
  it("keeps a predecessor lineage when a new physical item is merged", () => {
    const section = makeDraftMergeSection();
    const stableId = "abababab-abab-4bab-8bab-abababababab";
    const physicalId = "cdcdcdcd-cdcd-4dcd-8dcd-cdcdcdcdcdcd";
    const created: KanbanItem = {
      id: physicalId,
      stableId,
      parent: { kind: "product", id: PROJECT_ID },
      productId: PROJECT_ID,
      productName: "Test Product",
      activityId: null,
      stageNames: ["Development"],
      status: "paused",
      text: "Authoritative prior plan",
      tag: "delivery",
      author: "Test Lead",
      priorityRank: 6,
      pausedReason: "Waiting for approval",
    };

    const result = mergeItemsDraft(section, "next", [created]);

    expect(result.items).toContainEqual(
      expect.objectContaining({
        id: physicalId,
        stableId,
        type: "next",
        workflowStatus: "paused",
        pausedReason: "Waiting for approval",
        priorityRank: 6,
        tag: "delivery",
      }),
    );
  });

  it("merges item edits while preserving parent semantics, priority, and own-only filtering", () => {
    const section = makeDraftMergeSection();
    const next: KanbanItem[] = [
      {
        id: CURRENT_ITEM_ID,
        parent: { kind: "product", id: PROJECT_ID },
        productId: PROJECT_ID,
        productName: "Test Product",
        activityId: null,
        stageNames: ["Testing"],
        status: "completed",
        text: "Updated product item",
        author: "Test Lead",
        priorityRank: 7,
        pausedReason: "Should clear",
      },
      {
        id: ACTIVITY_ITEM_ID,
        parent: { kind: "activity", id: ACTIVITY_ID },
        productId: null,
        productName: "Ops rotation",
        activityId: ACTIVITY_ID,
        activityName: "Ops rotation",
        stageNames: ["Ignored"],
        status: "blocked",
        text: "Updated activity item",
        author: "Test Lead",
        priorityRank: 4,
      },
      {
        id: "foreign-item",
        parent: { kind: "product", id: PROJECT_ID },
        productId: PROJECT_ID,
        productName: "Test Product",
        activityId: null,
        status: "planned",
        text: "Foreign item",
        author: "Other Lead",
        priorityRank: null,
        foreign: true,
        stageNames: [],
      },
    ];

    const result = mergeItemsDraft(section, "current", next);

    expect(result.items).toHaveLength(2);
    expect(result.items.find((item) => item.id === "foreign-item")).toBeUndefined();
    const productItem = result.items.find((item) => item.id === CURRENT_ITEM_ID);
    expect(productItem).toMatchObject({
      stableId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
      projectId: PROJECT_ID,
      activityId: null,
      stageNames: ["Testing"],
      workflowStatus: "done",
      priorityRank: 7,
      pausedReason: null,
      text: "Updated product item",
    });
    const activityItem = result.items.find((item) => item.id === ACTIVITY_ITEM_ID);
    expect(activityItem).toMatchObject({
      stableId: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
      projectId: null,
      activityId: ACTIVITY_ID,
      stageNames: [],
      workflowStatus: "in_progress",
      priorityRank: 4,
    });
  });

  it("persists an at-risk display status as in_progress like any covering-risk overlay", () => {
    const section = makeDraftMergeSection();
    const result = mergeItemsDraft(section, "current", [
      {
        id: CURRENT_ITEM_ID,
        parent: { kind: "product", id: PROJECT_ID },
        productId: PROJECT_ID,
        productName: "Test Product",
        activityId: null,
        stageNames: ["Development"],
        status: "at-risk",
        text: "At-risk item",
        author: "Test Lead",
        priorityRank: null,
      },
    ]);

    expect(result.items.find((item) => item.id === CURRENT_ITEM_ID)).toMatchObject({
      workflowStatus: "in_progress",
    });
  });

  it("merges risks and decisions with activity-parent XOR fields and foreign rows stripped", () => {
    const section = makeDraftMergeSection();
    const risks: RiskEntry[] = [
      {
        id: RISK_ID,
        productId: "",
        productName: "",
        activityId: ACTIVITY_ID,
        activityName: "Ops rotation",
        stageNames: ["Ignored"],
        severity: "blocked",
        text: "Activity risk",
        impact: "Activity impact",
        mitigation: "Activity mitigation",
      },
      {
        id: "foreign-risk",
        productId: PROJECT_ID,
        productName: "Test Product",
        severity: "at-risk",
        text: "Foreign risk",
        impact: "Foreign impact",
        mitigation: "Foreign mitigation",
        foreign: true,
        stageNames: ["Planning"],
      },
    ];
    const decisions: DecisionEntry[] = [
      {
        id: DECISION_ID,
        productId: "",
        productName: "",
        activityId: ACTIVITY_ID,
        activityName: "Ops rotation",
        text: "Activity decision",
        owner: "New owner",
        impact: "New impact",
        deadline: "2026-07-09",
        stageNames: ["Ignored"],
      },
      {
        id: "foreign-decision",
        productId: PROJECT_ID,
        productName: "Test Product",
        text: "Foreign decision",
        owner: "Other",
        impact: "Other impact",
        deadline: null,
        foreign: true,
        stageNames: ["Planning"],
      },
    ];

    const riskResult = mergeRiskDraft(section, risks);
    const decisionResult = mergeDecisionDraft(section, decisions);

    expect(riskResult.risks).toHaveLength(1);
    expect(riskResult.risks[0]).toMatchObject({
      stableId: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
      projectId: null,
      activityId: ACTIVITY_ID,
      stageNames: [],
      risk: "Activity risk",
      severity: "blocked",
    });
    expect(decisionResult.decisions).toHaveLength(1);
    expect(decisionResult.decisions[0]).toMatchObject({
      stableId: "ffffffff-ffff-4fff-8fff-ffffffffffff",
      productId: null,
      activityId: ACTIVITY_ID,
      stageNames: [],
      text: "Activity decision",
      owner: "New owner",
      resolvedAt: new Date("2026-06-01T00:00:00Z"),
    });
    expect(decisionResult.decisions[0]?.deadline?.toISOString()).toBe("2026-07-09T00:00:00.000Z");
  });

  it("merges product and activity status updates without changing unrelated rows", () => {
    const baseSection = makeDraftMergeSection();
    const unrelatedActivity = {
      activityId: "aaaaaaaa-1111-4111-8111-111111111111",
      activityName: "Release coordination",
      status: "red" as const,
      jiraAccounts: [],
      linkedProducts: [],
      derivedStatus: "red" as const,
      alarmFloor: "red" as const,
    };
    const section = {
      ...baseSection,
      activities: [...baseSection.activities, unrelatedActivity],
    };
    const products: Product[] = [
      {
        id: PROJECT_ID,
        name: "Test Product",
        overallStatus: "blocked",
        stages: [
          {
            stageName: "Development",
            status: "blocked",
            ownership: "mine",
            assignee: null,
          },
          {
            stageName: "Testing",
            status: "at-risk",
            ownership: "locked",
            assignee: "OL",
          },
        ],
      },
    ];

    const productResult = mergeProductDraft(section, products);
    const activityResult = mergeActivityStatusDraft(productResult, ACTIVITY_ID, {
      status: "yellow",
    });

    // The at-risk risk of the fixture gives the product status, not the red mark.
    expect(productResult.projects[0]?.trafficLight).toBe("yellow");
    expect(productResult.projects[0]?.ownedStages).toEqual([
      expect.objectContaining({ stageName: "Development", status: "red" }),
      expect.objectContaining({ stageName: "Testing", status: "green" }),
    ]);
    expect(activityResult.activities[0]).toMatchObject({
      activityId: ACTIVITY_ID,
      status: "yellow",
    });
    expect(
      activityResult.activities.find(
        (activity) => activity.activityId === unrelatedActivity.activityId,
      ),
    ).toEqual(unrelatedActivity);
  });

  it("patches an existing item by id so published-lineage identity survives move actions", () => {
    const section = makeDraftMergeSection();

    const result = patchDraftItem(section, CURRENT_ITEM_ID, {
      type: "next",
      workflowStatus: "planned",
    });

    expect(result.items).toHaveLength(section.items.length);
    expect(result.items[0]).toMatchObject({
      id: CURRENT_ITEM_ID,
      stableId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
      type: "next",
      workflowStatus: "planned",
    });
  });
});

describe("unrelated product status merge", () => {
  it("sends no status for a product without marks, whatever was stored before", () => {
    const fixture = makeDraftMergeSection();
    const first = fixture.projects[0];
    if (!first) throw new Error("fixture product missing");
    const secondId = "10000000-0000-4000-8000-000000000001";
    const section = {
      ...fixture,
      risks: [],
      projects: [
        {
          ...first,
          trafficLight: "yellow" as const,
          ownedStages: first.ownedStages.map((stage) => ({
            ...stage,
            status: null,
          })),
        },
        {
          ...first,
          projectId: secondId,
          projectName: "Second product",
          trafficLight: "green" as const,
        },
      ],
    };
    const mapped = mapLeadProducts(section);
    const changed = mapped.map((product) =>
      product.id === secondId
        ? {
            ...product,
            stages: product.stages.map((stage) => ({
              ...stage,
              status: "empty" as const,
            })),
          }
        : product,
    );
    const merged = mergeProductDraft(section, changed);
    expect(merged.projects[0]?.trafficLight).toBe("yellow");
    expect(sectionToDraftPayload(merged).projectStatuses).toEqual([
      { projectId: PROJECT_ID, status: undefined },
      { projectId: secondId, status: undefined },
    ]);
    expect(merged.projects[1]?.trafficLight).toBeNull();
    expect(section.projects[0]?.trafficLight).toBe("yellow");
    const noOp = mergeProductDraft(section, mapped);
    expect(noOp.projects[0]?.trafficLight).toBe("yellow");
  });
});

describe("record lineage", () => {
  it("matches reminted risk and decision IDs by stable identity", () => {
    const section = makeDraftMergeSection();
    const riskRow = section.risks[0];
    const decisionRow = section.decisions[0];
    if (!riskRow || !decisionRow) throw new Error("Missing fixture rows");
    const risk = { ...riskRow, stableId: "risk-lineage" };
    const decision = { ...decisionRow, stableId: "decision-lineage" };
    const input = { ...section, risks: [risk], decisions: [decision] };
    const riskResult = mergeRiskDraft(input, [
      {
        id: "old-risk",
        stableId: "risk-lineage",
        productId: PROJECT_ID,
        productName: "Product",
        stageNames: [],
        severity: "blocked",
        text: "same",
        impact: "impact",
        mitigation: "mitigation",
      },
    ]);
    const decisionResult = mergeDecisionDraft(input, [
      {
        id: "old-decision",
        stableId: "decision-lineage",
        productId: PROJECT_ID,
        productName: "Product",
        stageNames: [],
        text: "same",
        owner: "Owner",
        impact: "impact",
        deadline: null,
      },
    ]);
    expect(riskResult.risks[0]).toMatchObject({
      id: risk.id,
      stableId: "risk-lineage",
    });
    expect(decisionResult.decisions[0]).toMatchObject({
      id: decision.id,
      stableId: "decision-lineage",
    });
  });
  it("rejects an ID collision with a different lineage", () => {
    const section = makeDraftMergeSection();
    const riskRow = section.risks[0];
    if (!riskRow?.id) throw new Error("Missing risk fixture id");
    const risk = { ...riskRow, id: riskRow.id, stableId: "original" };
    expect(() =>
      mergeRiskDraft({ ...section, risks: [risk] }, [
        {
          id: risk.id,
          stableId: "other",
          productId: PROJECT_ID,
          productName: "Product",
          stageNames: [],
          severity: "blocked",
          text: "same",
          impact: "impact",
          mitigation: "mitigation",
        },
      ]),
    ).toThrow();
  });
});

it("preserves identical risk text across different lineages and rejects duplicates", () => {
  const section = makeDraftMergeSection();
  const base: RiskEntry = {
    id: "one",
    stableId: "first",
    productId: PROJECT_ID,
    productName: "Product",
    stageNames: [],
    severity: "blocked",
    text: "same",
    impact: "impact",
    mitigation: "mitigation",
  };
  const result = mergeRiskDraft({ ...section, risks: [] }, [
    base,
    { ...base, id: "two", stableId: "second" },
  ]);
  expect(result.risks.map((risk) => risk.stableId)).toEqual(["first", "second"]);
  expect(() => mergeRiskDraft({ ...section, risks: [] }, [base, { ...base, id: "two" }])).toThrow(
    /lineage/,
  );
});
