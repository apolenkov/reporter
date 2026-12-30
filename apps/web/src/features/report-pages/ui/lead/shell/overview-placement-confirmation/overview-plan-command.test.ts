import {
  draftSaveSchema,
  reportSectionReadModelSchema,
  type ResolvePlanInput,
  resolvePlanInputSchema,
  validateStageOwnership,
} from "@weeklyreport/shared";
import { describe, expect, it } from "vitest";

import {
  makeProjectFixture,
  makeReportSectionFixture,
} from "../../../../../../test-utils/report-section-fixtures";
import type { OpenWorkRegisterItem } from "../lead-status-overview-2/open-work-register/open-work-register-model";
import type { OverviewPlanFields, OverviewPlanState } from "./overview-plan-command";
import {
  createOpenWorkPlanState,
  overviewPlanInput,
  overviewPlanRecoveryReason,
} from "./overview-plan-command";

type PlanInputState = Pick<OverviewPlanState, "fields" | "source" | "editorAtOpen">;

const DEVELOPMENT = {
  stageId: "60000000-0000-4000-8000-000000000007",
  stageName: "Development",
  sortOrder: 0,
};
const PRODUCT = makeProjectFixture({
  projectId: "product-1",
  stageSet: [DEVELOPMENT],
  ownedStages: [DEVELOPMENT],
});
const WEEKLY = makeProjectFixture();

const CURRENT_SOURCE: ResolvePlanInput["source"] = {
  kind: "current",
  recordId: "current-record",
};
const PRIOR_SOURCE: ResolvePlanInput["source"] = {
  kind: "prior",
  reportId: "60000000-0000-4000-8000-000000000001",
  recordId: "60000000-0000-4000-8000-000000000002",
};

function fields(patch: Partial<OverviewPlanFields> = {}): OverviewPlanFields {
  return {
    outcome: "done",
    resultText: "Delivered result",
    planText: "Next commitment",
    nextStepText: "Follow up next week",
    reason: "No longer needed",
    parent: { kind: "product", id: "product-1" },
    stageNames: ["Development"],
    ...patch,
  };
}

function state(
  fields_: OverviewPlanFields,
  source: ResolvePlanInput["source"] = CURRENT_SOURCE,
): PlanInputState {
  const section = makeReportSectionFixture({ projects: [PRODUCT, WEEKLY] });
  const editorAtOpen = { draft: { section } } as PlanInputState["editorAtOpen"];
  return { fields: fields_, source, editorAtOpen };
}

describe("overviewPlanInput", () => {
  it("sends an explicit empty stage list for a prior plan on a weekly project", () => {
    const parent = { kind: "product", id: WEEKLY.projectId } as const;
    const plan = state(fields({ outcome: "plan_next", parent, stageNames: [] }), PRIOR_SOURCE);
    const input = resolvePlanInputSchema.parse({
      ...overviewPlanInput(plan),
      reportSectionId: plan.editorAtOpen.draft.section.reportSectionId,
      version: 1,
      commandId: "60000000-0000-4000-8000-000000000006",
    });
    expect(input).toMatchObject({ parent, stageNames: [], source: PRIOR_SOURCE });
    const section = makeReportSectionFixture({ projects: [WEEKLY] });
    const payload = draftSaveSchema.parse({
      reportSectionId: input.reportSectionId,
      version: input.version,
      projectStatuses: [],
      risks: [],
      decisions: [],
      items: [
        {
          projectId: input.parent?.id,
          stageNames: input.stageNames,
          text: input.text,
          type: "next",
          workflowStatus: "planned",
          tag: "delivery",
        },
      ],
    });
    expect(reportSectionReadModelSchema.parse({ ...section, items: payload.items }).items).toEqual(
      payload.items,
    );
    expect(validateStageOwnership(section, payload)).toEqual([]);
  });

  it.each([
    ["unknown project", "unknown", []],
    ["unknown project with a borrowed stage", "unknown", ["Development"]],
    ["another lead's stage", PRODUCT.projectId, ["Development", "Testing"]],
    ["stage on a weekly project", WEEKLY.projectId, ["Development"]],
  ] as const)("rejects %s", (_name, id, stageNames) => {
    const parent = { kind: "product", id } as const;
    expect(() => overviewPlanInput(state(fields({ parent, stageNames })))).toThrow();
  });

  it("uses result text for Done without leaking plan or next-step text", () => {
    expect(
      overviewPlanInput(
        state(
          fields({
            outcome: "done",
            resultText: "  Delivered result  ",
            planText: "Must not become result",
            nextStepText: "Must not be sent",
          }),
        ),
      ),
    ).toEqual({
      source: CURRENT_SOURCE,
      outcome: "done",
      text: "Delivered result",
      parent: { kind: "product", id: "product-1" },
      stageNames: ["Development"],
    });
  });

  it("keeps Continue result and next step independent", () => {
    expect(
      overviewPlanInput(
        state(
          fields({
            outcome: "continue",
            resultText: "  Current delivery  ",
            planText: "Must not be sent",
            nextStepText: "  Verify production metrics  ",
          }),
        ),
      ),
    ).toEqual({
      source: CURRENT_SOURCE,
      outcome: "continue",
      text: "Current delivery",
      nextStepText: "Verify production metrics",
      parent: { kind: "product", id: "product-1" },
      stageNames: ["Development"],
    });
  });

  it("uses Plan next text for an immutable prior source and never sends nextStepText", () => {
    expect(
      overviewPlanInput(
        state(
          fields({
            outcome: "plan_next",
            resultText: "Must not become plan",
            planText: "  Reconcile the provider invoice  ",
            nextStepText: "Must not be sent for prior plan",
          }),
          PRIOR_SOURCE,
        ),
      ),
    ).toEqual({
      source: PRIOR_SOURCE,
      outcome: "plan_next",
      text: "Reconcile the provider invoice",
      parent: { kind: "product", id: "product-1" },
      stageNames: ["Development"],
    });
  });

  it("sends only the trimmed reason for Won't do and requires it", () => {
    expect(
      overviewPlanInput(
        state(
          fields({
            outcome: "wont_do",
            resultText: "Must not be sent",
            planText: "Must not be sent",
            nextStepText: "Must not be sent",
            reason: "  The dependency closed.  ",
          }),
        ),
      ),
    ).toEqual({
      source: CURRENT_SOURCE,
      outcome: "wont_do",
      reason: "The dependency closed.",
      parent: { kind: "product", id: "product-1" },
      stageNames: ["Development"],
    });

    expect(() =>
      overviewPlanInput(state(fields({ outcome: "wont_do", reason: " ".repeat(3) }))),
    ).toThrow("Explain why this plan will not be done.");
  });

  it.each([
    ["has no selected outcome", fields({ outcome: null }), "Choose a plan outcome."],
    [
      "has no resolved parent",
      fields({ parent: { kind: "unresolved" } }),
      "Select an attached product or activity.",
    ],
    ["uses a product without a stage", fields({ stageNames: [] }), "Select at least one stage."],
    // Table-driven case: the callback arguments follow the case-tuple positions.
  ] as const)("rejects a plan that %s", (_name, invalidFields, message) => {
    expect(() => overviewPlanInput(state(invalidFields))).toThrow(message);
  });

  it("clears product stages for an activity parent", () => {
    expect(
      overviewPlanInput(
        state(
          fields({
            outcome: "continue",
            parent: { kind: "activity", id: "activity-1" },
            stageNames: ["Must be discarded"],
            nextStepText: "",
          }),
        ),
      ),
    ).toEqual({
      source: CURRENT_SOURCE,
      outcome: "continue",
      text: "Delivered result",
      nextStepText: null,
      parent: { kind: "activity", id: "activity-1" },
      stageNames: [],
    });
  });

  it("captures immutable prior lineage and preselects explicit replan", () => {
    const reportId = "60000000-0000-4000-8000-000000000001";
    const recordId = "60000000-0000-4000-8000-000000000002";
    const stableId = "60000000-0000-4000-8000-000000000003";
    const productId = "60000000-0000-4000-8000-000000000004";
    const openWork: OpenWorkRegisterItem = {
      key: stableId,
      periodLabel: "Jul 6–12, 2026",
      action: { kind: "replan", label: "Replan deferred work" },
      occurrence: {
        source: "published",
        reportId,
        reportSectionId: "60000000-0000-4000-8000-000000000005",
        periodStart: new Date("2026-07-06T00:00:00.000Z"),
        periodEnd: new Date("2026-07-12T00:00:00.000Z"),
        parent: { kind: "product", id: productId, name: "Payments" },
        item: {
          id: recordId,
          stableId,
          projectId: productId,
          activityId: null,
          type: "next",
          text: "Reconcile provider invoices",
          tag: "delivery",
          workflowStatus: "postponed",
          carriedOver: false,
          pausedReason: null,
          stageNames: ["Development"],
        },
      },
    };
    const editor = {
      generation: "target-report:target-section",
      draft: {
        section: {
          projects: [{ ...PRODUCT, projectId: productId }],
          activities: [],
          items: [openWork.occurrence.item],
        },
      },
      view: { viewModel: { isReadOnly: false } },
    } as unknown as Parameters<typeof createOpenWorkPlanState>[0];

    const captured = createOpenWorkPlanState(editor, openWork);

    const weeklySection = makeReportSectionFixture({
      projects: [{ ...WEEKLY, projectId: productId }],
    });
    const weekly = createOpenWorkPlanState(
      { ...editor, draft: { ...editor.draft, section: weeklySection } },
      openWork,
    );
    expect(weekly.item.stageNames).toEqual(["Development"]);
    expect(overviewPlanInput(weekly)).toMatchObject({
      parent: { kind: "product", id: productId },
      stageNames: [],
    });

    expect(captured.source).toEqual({ kind: "prior", reportId, recordId });
    expect(captured.item.stableId).toBe(stableId);
    expect(captured.fields).toMatchObject({
      outcome: "plan_next",
      planText: "Reconcile provider invoices",
      parent: { kind: "product", id: productId },
      stageNames: ["Development"],
    });
    expect(overviewPlanInput(captured)).toMatchObject({
      source: { kind: "prior", reportId, recordId },
      outcome: "plan_next",
      text: "Reconcile provider invoices",
    });
    expect(
      createOpenWorkPlanState(editor, {
        ...openWork,
        action: { kind: "reopen", label: "Reopen in this report" },
      }).fields.outcome,
    ).toBe("plan_next");

    const current = {
      ...captured,
      source: { kind: "current" as const, recordId },
    };
    const owner = Symbol("owner");
    expect(overviewPlanRecoveryReason(editor, current, { owner })).toBeNull();
    const changedEditor = {
      ...editor,
      draft: {
        section: {
          ...editor.draft.section,
          items: [{ ...openWork.occurrence.item, text: "Changed elsewhere" }],
        },
      },
    } as unknown as Parameters<typeof overviewPlanRecoveryReason>[0];
    expect(overviewPlanRecoveryReason(changedEditor, current, { owner })).toContain(
      "changed while you were editing",
    );
    expect(
      overviewPlanRecoveryReason(
        editor,
        {
          ...current,
          attempt: {
            key: "resolve:{}",
            commandId: "60000000-0000-4000-8000-000000000006",
            owner: Symbol("previous mount"),
          },
        },
        { owner },
      ),
    ).toContain("unknown after navigation");
  });
});
