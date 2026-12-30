// The Overview composer is a create surface like any other: it must seed the
// editable stage selector from the open draft's remembered stage, and start
// empty when that Product has no remembered default.

import { describe, expect, it } from "vitest";

import { makeReportSectionFixture } from "../../../../../../test-utils/report-section-fixtures";
import {
  createDraftStageMemory,
  ownedStagesForProject,
  type Product,
  type StatusOverviewCreateTarget,
} from "../../../../../report-sections";
import type { LeadFormEditorHandle } from "../use-lead-form-data/use-lead-form-editor";
import { stageStartStillEligible } from "../use-overview-verdict-writes/use-stage-start-save";
import { createOverviewComposerState } from "./lead-status-overview-item-editor";

type ReadyEditor = Extract<LeadFormEditorHandle, { status: "ready" }>;

const REPORT_ID = "c0000000-0000-4000-8000-000000000001";
const SECTION_ID = "c0000000-0000-4000-8000-000000000002";
const PROJECT_ID = "c0000000-0000-4000-8000-000000000003";
const DEVELOPMENT_STAGE_ID = "c0000000-0000-4000-8000-000000000004";
const TESTING_STAGE_ID = "c0000000-0000-4000-8000-000000000005";

const PRODUCT: Product = {
  id: PROJECT_ID,
  name: "Payments",
  overallStatus: "on-track",
  stages: [
    {
      stageName: "Development",
      status: "on-track",
      ownership: "mine",
      assignee: "Test Lead",
    },
    {
      stageName: "Testing",
      status: "on-track",
      ownership: "mine",
      assignee: "Test Lead",
    },
  ],
};

function makeSection() {
  return makeReportSectionFixture({
    reportId: REPORT_ID,
    reportSectionId: SECTION_ID,
    projects: [
      {
        projectId: PROJECT_ID,
        projectName: "Payments",
        trafficLight: "green",
        ownedStages: [
          {
            stageId: DEVELOPMENT_STAGE_ID,
            stageName: "Development",
            sortOrder: 0,
            status: "green",
          },
          {
            stageId: TESTING_STAGE_ID,
            stageName: "Testing",
            sortOrder: 1,
            status: "green",
          },
        ],
        stageSet: [
          {
            stageId: DEVELOPMENT_STAGE_ID,
            stageName: "Development",
            sortOrder: 0,
          },
          {
            stageId: TESTING_STAGE_ID,
            stageName: "Testing",
            sortOrder: 1,
          },
        ],
      },
    ],
  });
}

function rememberedStageMemory(stageName: string) {
  const memory = createDraftStageMemory();
  const recordId = "saved-item";
  memory.stageChangedSelections([{ recordId, productId: PROJECT_ID, stageNames: [stageName] }]);
  memory.confirmPersisted({
    items: [{ id: recordId, projectId: PROJECT_ID, stageNames: [stageName] }],
    risks: [],
    decisions: [],
  });
  return memory;
}

function readyEditor(stageMemory: ReturnType<typeof createDraftStageMemory>): ReadyEditor {
  return {
    status: "ready",
    generation: `${REPORT_ID}:${SECTION_ID}`,
    draft: { section: makeSection(), stageMemory },
    view: {
      viewModel: {
        products: [PRODUCT],
        activityOptions: [],
        currentUser: { name: "Test Lead" },
      },
    },
  } as unknown as ReadyEditor;
}

const CREATE_TARGET: StatusOverviewCreateTarget = {
  source: "current",
  unitKind: "product",
  unitId: PROJECT_ID,
};

describe("createOverviewComposerState — draft stage default", () => {
  it("filters noncanonical and foreign product stages from current section ownership", () => {
    const section = makeSection();
    const project = section.projects[0];
    if (!project) throw new Error("Expected an owned project fixture");
    const stage = project.ownedStages[0];
    if (!stage) throw new Error("Expected an owned stage fixture");
    const withNoncanonical = {
      ...section,
      projects: [
        {
          ...project,
          ownedStages: [...project.ownedStages, { ...stage, stageName: "Old stage" }],
        },
      ],
    };
    expect(ownedStagesForProject(withNoncanonical, PROJECT_ID)).toEqual(["Development", "Testing"]);
    expect(ownedStagesForProject(withNoncanonical, "foreign-product")).toEqual([]);
  });
  it("rejects stale selected stages and accepts an explicitly corrected selection", () => {
    const section = makeSection();
    expect(stageStartStillEligible(section, PROJECT_ID, ["Testing"])).toBe(true);
    expect(stageStartStillEligible(section, PROJECT_ID, ["Old stage"])).toBe(false);
    expect(stageStartStillEligible(section, PROJECT_ID, [])).toBe(false);
  });
  it("accepts a switch from a stage to a weekly object only in this section", () => {
    const section = makeSection();
    const project = section.projects[0];
    if (!project) throw new Error("Expected an owned project fixture");
    const weekly = { ...project, ownedStages: [], stageSet: [] };
    const switched = { ...section, projects: [weekly] };
    expect(stageStartStillEligible(switched, PROJECT_ID, [])).toBe(true);
    expect(stageStartStillEligible(switched, PROJECT_ID, ["Testing"])).toBe(false);
    expect(stageStartStillEligible(switched, "foreign-product", [])).toBe(false);
    const assignedElsewhere = { ...weekly, stageSet: project.ownedStages };
    expect(
      stageStartStillEligible({ ...section, projects: [assignedElsewhere] }, PROJECT_ID, []),
    ).toBe(false);
    expect(
      stageStartStillEligible({ ...section, projects: [weekly, project] }, PROJECT_ID, []),
    ).toBe(false);
  });
  it("seeds a new Overview item with the remembered stage", () => {
    const state = createOverviewComposerState(
      readyEditor(rememberedStageMemory("Testing")),
      CREATE_TARGET,
      null,
    );

    expect(state.draftStore.getSnapshot().stageNames).toEqual(["Testing"]);
  });

  it("starts with the first owned stage for a multi-stage Product without a remembered stage", () => {
    const state = createOverviewComposerState(
      readyEditor(createDraftStageMemory()),
      CREATE_TARGET,
      null,
    );

    expect(state.draftStore.getSnapshot().stageNames).toEqual(["Development"]);
  });
});
