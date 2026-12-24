import { act, renderHook, type RenderHookResult } from "@testing-library/react";
import type { LeadStatusOverviewOutput, ReportSectionReadModel } from "@weeklyreport/shared";
import { type Mock, vi } from "vitest";

import { makeReportSectionFixture } from "../../../../../../test-utils/report-section-fixtures";
import type { PlanVerdict, StatusOverviewItem } from "../../../../../report-sections";
import type { LeadFormOutcomeResult } from "../../../../../report-sections/client";
import type { OccupiedWeek } from "../overview-placement-confirmation/overview-placement-confirmation";
import type { LeadFormEditorHandle } from "../use-lead-form-data/use-lead-form-editor";
import type { OverviewUndoWrite, UndoOffer } from "../use-overview-record-editor/use-overview-undo";
import { useOverviewVerdictActions } from "../use-overview-record-editor/use-overview-verdict-actions";

type ReadyEditor = Extract<LeadFormEditorHandle, { status: "ready" }>;
type SectionItem = ReportSectionReadModel["items"][number];
type Resolve = ReadyEditor["outcomes"]["resolve"];

export const PRIOR_REPORT = "80000000-0000-4000-8000-000000000001";
export const PRIOR_ID = "80000000-0000-4000-8000-000000000002";
export const STABLE_ID = "80000000-0000-4000-8000-000000000003";
const PROJECT_ID = "80000000-0000-4000-8000-000000000004";
export const LINKED_ID = "80000000-0000-4000-8000-000000000005";
export const CREATED_ID = "80000000-0000-4000-8000-000000000006";
export const NEXT_TWIN_ID = "80000000-0000-4000-8000-000000000007";

export function record(overrides: Partial<SectionItem>): SectionItem {
  return {
    id: PRIOR_ID,
    stableId: STABLE_ID,
    projectId: PROJECT_ID,
    type: "next",
    text: "Ship the importer",
    tag: "delivery",
    workflowStatus: "planned",
    carriedOver: false,
    stageNames: ["Development"],
    priorityRank: 1,
    ...overrides,
  };
}

export const projects = [
  {
    projectId: PROJECT_ID,
    projectName: "Payments",
    trafficLight: "green" as const,
  },
];
export const priorSection = makeReportSectionFixture({
  projects,
  items: [record({})],
});
const output = {
  current: { reportId: "x", section: makeReportSectionFixture({}) },
  predecessor: {
    availability: "available",
    source: "published",
    reportId: PRIOR_REPORT,
    periodStart: new Date("2026-08-24T00:00:00.000Z"),
    periodEnd: new Date("2026-08-30T00:00:00.000Z"),
    section: priorSection,
  },
} as unknown as LeadStatusOverviewOutput;

export const overviewItem = {
  key: `previous:${STABLE_ID}`,
  recordId: PRIOR_ID,
  stableId: STABLE_ID,
  source: "previous",
  text: "Ship the importer",
  verdict: "pending",
} as unknown as StatusOverviewItem;

interface EditorState {
  section: ReportSectionReadModel;
  pending: boolean;
  dirty: boolean;
  canExecute: boolean;
  autosaveState: "idle" | "error";
}

interface OverviewVerdictActionsResult {
  readonly placement: {
    readonly ask: (week: OccupiedWeek) => Promise<boolean>;
    readonly week: OccupiedWeek | null;
    readonly choose: (accept: boolean) => void;
  };
  readonly onVerdict: (
    item: StatusOverviewItem,
    verdict: PlanVerdict,
    reason?: string,
  ) => Promise<string | null>;
  readonly onConfirmAll: () => void;
  readonly pendingReviewCount: number;
}

interface SetupResult {
  readonly hook: RenderHookResult<OverviewVerdictActionsResult, { readonly editor: ReadyEditor }>;
  readonly apply: Mock<ReadyEditor["draft"]["apply"]>;
  readonly resolve: Mock<Resolve>;
  readonly commit: (next: Partial<EditorState>) => void;
  readonly state: EditorState;
  readonly saveNow: Mock<() => Promise<void>>;
  readonly getEditor: () => ReadyEditor;
}

interface SetupOptions {
  readonly announce?: ((offer: UndoOffer) => void) | undefined;
  readonly guardedWrite?: ((change: OverviewUndoWrite) => Promise<boolean>) | undefined;
  readonly linked?: Partial<SectionItem> | undefined;
  readonly nextTwin?: boolean;
  readonly resolve?: (
    state: EditorState,
    commit: (next: Partial<EditorState>) => void,
  ) => Promise<LeadFormOutcomeResult>;
  readonly pendingReviewCount?: number;
  readonly initial?: Partial<EditorState>;
  readonly save?: ((commit: (next: Partial<EditorState>) => void) => void) | undefined;
}

type Apply = ReadyEditor["draft"]["apply"];
type Commit = (next: Partial<EditorState>) => void;

function initialEditorState({ linked, nextTwin = false, initial = {} }: SetupOptions): EditorState {
  const items = [
    ...(linked ? [record({ id: LINKED_ID, type: "current", ...linked })] : []),
    ...(nextTwin ? [record({ id: NEXT_TWIN_ID, type: "next" })] : []),
  ];
  return {
    section: makeReportSectionFixture({ projects, items }),
    pending: false,
    dirty: false,
    canExecute: true,
    autosaveState: "idle",
    ...initial,
  };
}

// The draft takes an item patch the way the real reducer does.
function reduceItemPatches(apply: Mock<Apply>, state: EditorState, commit: Commit): void {
  apply.mockImplementation((patch) => {
    if (patch.kind !== "item-patch") return;
    commit({
      section: {
        ...state.section,
        items: state.section.items.map((item) =>
          item.id === patch.itemId ? { ...item, ...patch.patch } : item,
        ),
      },
      dirty: true,
      canExecute: false,
    });
  });
}

function commitCreatedRecord(commit: Commit): Promise<LeadFormOutcomeResult> {
  const result = {
    stableId: STABLE_ID,
    replayed: false,
    section: makeReportSectionFixture({
      projects,
      items: [record({ id: CREATED_ID, type: "current" })],
    }),
  } satisfies LeadFormOutcomeResult;
  commit({ section: result.section });
  return Promise.resolve(result);
}

function renderVerdictActions(build: () => ReadyEditor, options: SetupOptions) {
  const { guardedWrite, announce } = options;
  return renderHook(
    ({ editor }) => useOverviewVerdictActions(editor, output, { guardedWrite, announce }),
    { initialProps: { editor: build() } },
  );
}

function editorCommands(options: SetupOptions, commit: Commit) {
  return {
    apply: vi.fn<Apply>(),
    resolveCommand: vi.fn<Resolve>(),
    saveNow: vi.fn(() => {
      options.save?.(commit);
      return Promise.resolve();
    }),
    pendingReviewCount: options.pendingReviewCount ?? 0,
  };
}

export function setup(options: SetupOptions = {}): SetupResult {
  const { resolve } = options;
  const state = initialEditorState(options);
  const commands = editorCommands(options, commit);
  const { apply, resolveCommand, saveNow } = commands;
  const build = () => makeReadyEditor(state, commands);
  const hook = renderVerdictActions(build, options);
  function commit(next: Partial<EditorState>) {
    Object.assign(state, next);
    act(() => {
      hook.rerender({ editor: build() });
    });
  }
  reduceItemPatches(apply, state, commit);
  resolveCommand.mockImplementation(
    resolve ? () => resolve(state, commit) : () => commitCreatedRecord(commit),
  );
  return { hook, apply, resolve: resolveCommand, commit, state, saveNow, getEditor: build };
}

interface EditorCommands {
  readonly apply: Apply;
  readonly saveNow: () => Promise<void>;
  readonly resolveCommand: Resolve;
  readonly pendingReviewCount: number;
}

function outcomeCommands(state: EditorState, resolve: Resolve) {
  return {
    pending: state.pending,
    canExecute: state.canExecute,
    blockedReason: state.canExecute
      ? null
      : "Wait for autosave to finish before changing an outcome.",
    resolve,
  };
}

function makeReadyEditor(
  state: EditorState,
  { apply, saveNow, resolveCommand, pendingReviewCount }: EditorCommands,
): ReadyEditor {
  return {
    status: "ready",
    draft: {
      section: state.section,
      apply,
      dirty: state.dirty,
      save: saveNow,
      autosave: { state: state.autosaveState, isInFlight: false },
    },
    outcomes: outcomeCommands(state, resolveCommand),
    view: {
      viewModel: { isReadOnly: false },
      submitReadiness: { pendingReviewCount },
    },
  } as unknown as ReadyEditor;
}
