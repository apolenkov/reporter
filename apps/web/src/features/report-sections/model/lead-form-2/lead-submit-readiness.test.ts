import { describe, expect, it } from "vitest";

import { expectDefined } from "../../../../test-utils/expect-defined.js";
import { makeReportSectionFixture } from "../../../../test-utils/report-section-fixtures";
import {
  deriveLeadSubmitReadiness,
  type LeadSubmitReadinessInput,
  pendingReviewLabel,
} from "../lead-submit-readiness/lead-submit-readiness";
import type { Product, RiskEntry } from "../status-overview-next-step/types";
import type { DraftSaveContent } from "./lead-section-draft-payload";
import { buildLeadSubmitPayload } from "./lead-submit-payload";

const SECTION_ID = "10000000-0000-4000-8000-000000000001";
const PRODUCT_ID = "10000000-0000-4000-8000-000000000002";
const ACTIVITY_ID = "10000000-0000-4000-8000-000000000003";
const STAGE_ONE_ID = "10000000-0000-4000-8000-000000000004";
const STAGE_TWO_ID = "10000000-0000-4000-8000-000000000005";
const STAGE_THREE_ID = "10000000-0000-4000-8000-000000000006";
const STAGE_FOUR_ID = "10000000-0000-4000-8000-000000000007";
const CARRIED_ITEM_ID = "10000000-0000-4000-8000-000000000008";

const draft: DraftSaveContent = {
  reportSectionId: SECTION_ID,
  status: "draft",
  projectStatuses: [{ projectId: PRODUCT_ID, status: undefined }],
  activityStatuses: [{ activityId: ACTIVITY_ID, status: null, note: null }],
  stageStatuses: [
    { projectId: PRODUCT_ID, stageId: STAGE_ONE_ID, status: null },
    { projectId: PRODUCT_ID, stageId: STAGE_TWO_ID, status: "red" },
  ],
  items: [
    {
      projectId: PRODUCT_ID,
      activityId: null,
      type: "current",
      text: "Implement the report",
      tag: "delivery",
      nextStepText: null,
      workflowStatus: "in_progress",
      carriedOver: false,
      stageNames: ["Development"],
      priorityRank: 1,
      pausedReason: null,
    },
  ],
  risks: [],
  decisions: [],
};

const products: Product[] = [
  {
    id: PRODUCT_ID,
    name: "Portal",
    overallStatus: "on-track",
    stages: [
      {
        stageName: "Development",
        status: "on-track",
        ownership: "mine",
        assignee: null,
      },
    ],
  },
];

const baseInput: LeadSubmitReadinessInput = {
  draftSection: makeReportSectionFixture({
    reportSectionId: SECTION_ID,
    version: 7,
    projects: [
      {
        projectId: PRODUCT_ID,
        projectName: "Portal",
        trafficLight: null,
      },
    ],
  }),
  draftPayload: draft,
  products,
  activities: [{ id: ACTIVITY_ID, name: "Hiring" }],
  stages: [
    { projectId: PRODUCT_ID, stageId: STAGE_ONE_ID, name: "Development" },
    { projectId: PRODUCT_ID, stageId: STAGE_TWO_ID, name: "Testing" },
  ],
  ownRisks: [],
  autosaveState: "idle",
  submitPending: false,
};

describe("deriveLeadSubmitReadiness", () => {
  it("identifies only unset statuses as submit-time promotions", () => {
    const readiness = deriveLeadSubmitReadiness(baseInput);

    expect(readiness.unsetStatuses.map((item) => item.label)).toEqual([
      "Portal",
      "Hiring",
      "Portal / Development",
    ]);
    expect(readiness.willAutoPromote.map((item) => item.label)).toEqual([
      "Portal",
      "Hiring",
      "Portal / Development",
    ]);
    expect(readiness.canOpenConfirmation).toBe(true);
  });

  it("names the product whose committed risk lacks a stage link", () => {
    const risk: RiskEntry = {
      id: "risk-1",
      productId: PRODUCT_ID,
      productName: "Portal",
      severity: "blocked",
      text: "Release risk",
      impact: "Date slips",
      mitigation: "Reduce scope",
      stageNames: [],
    };
    const readiness = deriveLeadSubmitReadiness({
      ...baseInput,
      products: [{ ...expectDefined(products[0]), overallStatus: "blocked" }],
      ownRisks: [risk],
      autosaveState: "error",
    });

    expect(readiness.blockingIssues).toEqual([
      {
        id: `risk-stage:${PRODUCT_ID}`,
        label: "Portal: specify stages for committed risks.",
        overviewFocus: `product:${PRODUCT_ID}`,
      },
    ]);
    expect(readiness.autosaveState).toBe("error");
    expect(readiness.canOpenConfirmation).toBe(false);
  });

  it("blocks confirmation by name while a saved risk or decision is unfinished", () => {
    const RISK_ID = "10000000-0000-4000-8000-000000000009";
    const DECISION_ID = "10000000-0000-4000-8000-00000000000a";
    const readiness = deriveLeadSubmitReadiness({
      ...baseInput,
      draftPayload: {
        ...draft,
        risks: [
          {
            stableId: RISK_ID,
            projectId: PRODUCT_ID,
            activityId: null,
            risk: "Vendor may slip",
            impact: null,
            mitigation: "Second vendor",
            severity: "at-risk",
            stageNames: ["Development"],
          },
        ],
        decisions: [
          {
            stableId: DECISION_ID,
            productId: PRODUCT_ID,
            activityId: null,
            text: "Choose a vendor",
            owner: "Test Lead",
            impact: null,
            deadline: null,
            resolvedAt: null,
            stageNames: [],
          },
        ],
      },
    });

    expect(readiness.blockingIssues).toEqual([
      {
        id: `unfinished-risk:${RISK_ID}`,
        label: 'Finish the risk "Vendor may slip": add its impact.',
        overviewFocus: `finish-risk:${RISK_ID}`,
      },
      {
        id: `unfinished-decision:${DECISION_ID}`,
        label: 'Finish the decision "Choose a vendor": add its impact.',
        overviewFocus: `finish-decision:${DECISION_ID}`,
      },
    ]);
    expect(readiness.canOpenConfirmation).toBe(false);
  });

  it("blocks confirmation when a section project has no Current Week item", () => {
    const readiness = deriveLeadSubmitReadiness({
      ...baseInput,
      draftPayload: {
        ...draft,
        items: draft.items.map((item) => ({
          ...item,
          type: "next",
          workflowStatus: "planned",
        })),
      },
    });

    expect(readiness.blockingIssues).toEqual([
      {
        id: "submit-validation:MISSING_CURRENT_ITEM:0",
        label: "Product Portal needs at least one Current Week item.",
        overviewFocus: `add:product:${PRODUCT_ID}`,
      },
    ]);
    expect(readiness.canOpenConfirmation).toBe(false);
  });

  it("blocks confirmation until carried Current work has a progress update", () => {
    const readiness = deriveLeadSubmitReadiness({
      ...baseInput,
      draftPayload: {
        ...draft,
        items: draft.items.map((item) => ({
          ...item,
          stableId: CARRIED_ITEM_ID,
          carriedOver: true,
        })),
      },
    });

    expect(readiness.blockingIssues).toEqual([
      {
        id: `submit-validation:UNCONFIRMED_CARRIED_ITEM:${CARRIED_ITEM_ID}`,
        label: "Confirm the status of carried-over work “Implement the report”.",
        overviewFocus: `confirm:current:${CARRIED_ITEM_ID}`,
      },
    ]);
    expect(readiness.canOpenConfirmation).toBe(false);
  });

  it("counts every unconfirmed carried Current item and nothing else", () => {
    const [base] = draft.items;
    const carried = (stableId: string, over: object = {}) => ({
      ...expectDefined(base),
      stableId,
      carriedOver: true,
      ...over,
    });
    const readiness = deriveLeadSubmitReadiness({
      ...baseInput,
      draftPayload: {
        ...draft,
        items: [
          carried(CARRIED_ITEM_ID),
          carried("10000000-0000-4000-8000-000000000009"),
          // Next, already confirmed and prior-only work never count.
          carried("10000000-0000-4000-8000-00000000000a", { type: "next" }),
          carried("10000000-0000-4000-8000-00000000000b", {
            carriedOver: false,
          }),
        ],
      },
    });

    expect(readiness.pendingReviewCount).toBe(2);
    expect(
      readiness.blockingIssues.filter((issue) =>
        issue.id.startsWith("submit-validation:UNCONFIRMED_CARRIED_ITEM:"),
      ),
    ).toHaveLength(2);
  });

  it("reports zero pending items once continuations are confirmed", () => {
    expect(deriveLeadSubmitReadiness(baseInput).pendingReviewCount).toBe(0);
    expect(deriveLeadSubmitReadiness({ ...baseInput, draftPayload: null }).pendingReviewCount).toBe(
      0,
    );
  });

  it("formats the review counter", () => {
    expect(pendingReviewLabel(2)).toBe("2 to review");
  });

  it("links an invalid Next plan to its matching Overview editor", () => {
    const readiness = deriveLeadSubmitReadiness({
      ...baseInput,
      draftPayload: {
        ...draft,
        items: draft.items.map((item) => ({
          ...item,
          id: CARRIED_ITEM_ID,
          stableId: CARRIED_ITEM_ID,
          type: "next",
          workflowStatus: "planned",
          nextStepText: "A second next plan",
        })),
      },
    });

    expect(readiness.blockingIssues).toEqual([
      {
        id: "submit-schema:items.0.nextStepText:custom:0",
        label: "Only unfinished current work may have a next-period commitment.",
        overviewFocus: `edit:next:${CARRIED_ITEM_ID}`,
      },
    ]);
  });

  it("labels schema blockers in Russian from the dictionary", () => {
    const readiness = deriveLeadSubmitReadiness(
      {
        ...baseInput,
        draftPayload: {
          ...draft,
          items: draft.items.map((item) => ({
            ...item,
            id: CARRIED_ITEM_ID,
            stableId: CARRIED_ITEM_ID,
            type: "next",
            workflowStatus: "planned",
            nextStepText: "A second next plan",
          })),
        },
      },
      "ru",
    );

    expect(readiness.blockingIssues[0]?.label).toBe(
      "Следующий шаг можно указать только для незавершённой текущей работы.",
    );
  });

  it("blocks an absent draft and disables confirmation while submit is pending", () => {
    const absent = deriveLeadSubmitReadiness({
      ...baseInput,
      draftPayload: null,
    });
    const pending = deriveLeadSubmitReadiness({
      ...baseInput,
      submitPending: true,
    });

    expect(absent.blockingIssues[0]?.id).toBe("missing-draft");
    expect(absent.canOpenConfirmation).toBe(false);
    expect(pending.blockingIssues).toEqual([]);
    expect(pending.canOpenConfirmation).toBe(false);
  });
});

describe("buildLeadSubmitPayload", () => {
  // Submit preserves explicit red/yellow/green stage choices and promotes only
  // unset statuses to green; risks apply their separate severity floor.
  it("promotes an unset stage to green and includes it in the warning", () => {
    const payload = buildLeadSubmitPayload(draft, 7);
    const readiness = deriveLeadSubmitReadiness(baseInput);

    expect(payload.version).toBe(7);
    expect(payload.projectStatuses[0]?.status).toBe("green");
    expect(payload.activityStatuses[0]?.status).toBe("green");
    expect(payload.stageStatuses[0]?.status).toBe("green");
    expect(readiness.unsetStatuses.map((status) => status.id)).toContain(
      `stage:${PRODUCT_ID}:${STAGE_ONE_ID}`,
    );
    expect(payload.confirmed).toBe(true);
  });

  it("submits every stage of a product without risks as on track", () => {
    const payload = buildLeadSubmitPayload(
      {
        ...draft,
        stageStatuses: [
          ...(draft.stageStatuses ?? []),
          { projectId: PRODUCT_ID, stageId: STAGE_THREE_ID, status: "yellow" },
          { projectId: PRODUCT_ID, stageId: STAGE_FOUR_ID, status: "green" },
        ],
      },
      7,
    );
    const readiness = deriveLeadSubmitReadiness(baseInput);

    expect(payload.stageStatuses.map((status) => status.status)).toEqual([
      "green",
      "green",
      "green",
      "green",
    ]);
    expect(readiness.unsetStatuses.map((status) => status.id)).not.toContain(
      `stage:${PRODUCT_ID}:${STAGE_TWO_ID}`,
    );
  });
});

it("targets the invalid risk field when the rest of the record is complete", () => {
  const readiness = deriveLeadSubmitReadiness({
    ...baseInput,
    draftPayload: {
      ...draft,
      risks: [
        {
          stableId: CARRIED_ITEM_ID,
          projectId: PRODUCT_ID,
          activityId: null,
          risk: "Delay",
          impact: "Missed delivery",
          mitigation: "x".repeat(10_000),
          severity: "at-risk",
          stageNames: ["Development"],
        },
      ],
    },
  });
  expect(readiness.blockingIssues).toContainEqual(
    expect.objectContaining({
      overviewFocus: `finish-risk:${CARRIED_ITEM_ID}/mitigation`,
    }),
  );
});

it("targets the owning card for an omitted status and an invalid item without identity", () => {
  const missing = deriveLeadSubmitReadiness({
    ...baseInput,
    draftPayload: { ...draft, projectStatuses: [] },
  });
  expect(missing.blockingIssues[0]?.overviewFocus).toBe(`product:${PRODUCT_ID}`);
  const invalid = deriveLeadSubmitReadiness({
    ...baseInput,
    draftPayload: {
      ...draft,
      items: draft.items.map((item) => ({
        ...item,
        type: "next",
        workflowStatus: "planned",
        nextStepText: "Extra",
      })),
    },
  });
  expect(invalid.blockingIssues[0]?.overviewFocus).toBe(`product:${PRODUCT_ID}`);
});
