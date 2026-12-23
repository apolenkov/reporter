import type { MyHistoryEntry, ReportSectionReadModel } from "@weeklyreport/shared";

import type { CrossAuthorContentRow } from "../item-status/lead-cross-author-content";
import { makeDraftMergeSection, PROJECT_ID } from "./draft/lead-form-draft-merge-test-fixtures";
import { type LeadFormLoadedInput } from "./lead-form-loaded-view-model";

export const FOREIGN_AUTHOR_ID = "f0f0f0f0-f0f0-4f0f-8f0f-f0f0f0f0f0f0";

export const NEXT_ITEM_ID = "12121212-1212-4121-8121-121212121212";

export const CURRENT_ITEM_RANK = 2;

export const NEXT_ITEM_RANK = 5;

export function makeSection(): ReportSectionReadModel {
  const section = makeDraftMergeSection();
  return {
    ...section,
    items: [
      ...section.items,
      {
        id: NEXT_ITEM_ID,
        stableId: "34343434-3434-4343-8343-343434343434",
        projectId: PROJECT_ID,
        activityId: null,
        type: "next",
        text: "Planned next item",
        tag: "general",
        workflowStatus: "postponed",
        carriedOver: false,
        stageNames: [],
        priorityRank: NEXT_ITEM_RANK,
        pausedReason: null,
      },
    ],
  };
}

function foreignItems(): CrossAuthorContentRow["items"] {
  return [
    {
      id: "fi-current",
      projectId: PROJECT_ID,
      type: "current",
      text: "Foreign current item",
      workflowStatus: "paused",
      stageNames: ["Development"],
    },
    {
      id: "fi-next",
      projectId: PROJECT_ID,
      type: "next",
      text: "Foreign next item",
      workflowStatus: "planned",
      stageNames: [],
    },
  ];
}

function foreignRisks(): CrossAuthorContentRow["risks"] {
  return [
    {
      id: "fr-1",
      projectId: PROJECT_ID,
      risk: "Foreign risk",
      impact: "Foreign impact",
      mitigation: "Foreign mitigation",
      severity: "at-risk",
      stageNames: ["Testing"],
    },
  ];
}

function foreignDecisions(): CrossAuthorContentRow["decisions"] {
  return [
    {
      id: "fd-1",
      productId: PROJECT_ID,
      text: "Foreign decision",
      owner: "Foreign Owner",
      impact: "Foreign impact",
      deadline: null,
      stageNames: [],
    },
  ];
}

function makeForeignContent(): CrossAuthorContentRow[] {
  return [
    {
      authorId: FOREIGN_AUTHOR_ID,
      authorName: "Foreign Lead",
      authorRole: "lead",
      items: foreignItems(),
      risks: foreignRisks(),
      decisions: foreignDecisions(),
    },
  ];
}

export function makeInput(overrides: Partial<LeadFormLoadedInput> = {}): LeadFormLoadedInput {
  const { locale, ...rest } = overrides;
  const section = makeSection();
  return {
    active: section,
    draftSection: section,
    serverReadOnly: false,
    canRequestReopen: false,
    publishedLineage: { itemStableIds: [], decisionStableIds: [] },
    history: [],
    crossAuthors: [],
    foreignContent: undefined,
    isEveryone: false,
    visibilityHydrated: true,
    isForeignSlidesDeck: false,
    isSubmitted: false,
    selectedPeriodId: "",
    showArchivePeriods: false,
    ...rest,
    locale: locale ?? "en",
  };
}

// Everyone selected, hydrated, own deck — the full-content merge context.
export function makeEveryoneInput(
  overrides: Partial<LeadFormLoadedInput> = {},
): LeadFormLoadedInput {
  return makeInput({
    isEveryone: true,
    foreignContent: makeForeignContent(),
    ...overrides,
  });
}

export function makeHistoryEntry(
  reportId: string,
  periodStart: string,
  overrides: Partial<MyHistoryEntry> = {},
): MyHistoryEntry {
  return {
    sectionId: `section-${reportId}`,
    reportId,
    periodStart: new Date(periodStart),
    periodEnd: new Date(periodStart),
    deadline: null,
    reportStatus: "draft",
    sectionStatus: "draft",
    submittedAt: null,
    publishedAt: null,
    ...overrides,
  };
}

export const foreignRowIds = (rows: readonly { id: string }[]): string[] =>
  rows.filter((row) => row.id.startsWith("foreign:")).map((row) => row.id);
