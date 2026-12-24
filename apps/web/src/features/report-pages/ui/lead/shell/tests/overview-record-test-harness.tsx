import type { QueryClient } from "@tanstack/react-query";
import {
  authorReportSectionReadModelSchema,
  type ReportSectionReadModel,
} from "@weeklyreport/shared";
import type { ReactNode } from "react";
import type { JSX } from "react";
import { vi } from "vitest";

import { leadFormGenerationOf, type StatusOverviewModel } from "../../../../../report-sections";
import { buildAutosaveHarness } from "../../../../../report-sections/model/autosave/conflict-retained-edits/use-lead-form-autosave-harness";
import { formSectionOf } from "../../../../../report-sections/model/form-section";
import { mapLeadProducts } from "../../../../../report-sections/model/item-status/lead-form-periods-products";
import { makeDraftMergeSection } from "../../../../../report-sections/model/lead-form/draft/lead-form-draft-merge-test-fixtures";
import type { LeadFormDraftSaveInput } from "../../../../../report-sections/model/lead-form/lead-form-write-port/lead-form-write-port";
import type { InMemoryLeadFormWriteAdapter } from "../../../../../report-sections/model/lead-form/lead-form-write-port/lead-form-write-port.in-memory";
import {
  type LeadFormDraftCore,
  useLeadFormDraftCore,
} from "../../../../../report-sections/model/lead-form/use-lead-form-draft-core/use-lead-form-draft-core";
import type { ReadyEditor } from "../use-open-work-register/use-overview-controller";
import {
  type OverviewRecordEditorResult,
  useOverviewRecordEditor,
} from "../use-overview-record-editor/use-overview-record-editor";

interface RecordEditorHookResult {
  readonly record: OverviewRecordEditorResult;
  readonly draft: LeadFormDraftCore;
  readonly editor: ReadyEditor;
  readonly model: StatusOverviewModel;
}

interface RecordEditorHarnessResult {
  readonly wrapper: ({ children }: { children: ReactNode }) => JSX.Element;
  readonly calls: LeadFormDraftSaveInput[];
  readonly queryClient: QueryClient;
  readonly writePort: InMemoryLeadFormWriteAdapter;
  readonly useEditor: (options?: {
    readonly readOnly?: boolean;
    readonly unavailable?: boolean;
    readonly scopeChanged?: boolean;
    readonly serverSection?: ReportSectionReadModel;
  }) => RecordEditorHookResult;
  readonly server: ReportSectionReadModel;
  readonly reply: (request: LeadFormDraftSaveInput) => ReportSectionReadModel;
}

type MutationFn = NonNullable<Parameters<typeof buildAutosaveHarness>[0]>["mutationFn"];
type EditorOptions = NonNullable<Parameters<RecordEditorHarnessResult["useEditor"]>[0]>;

function savedSection(server: ReportSectionReadModel, request: LeadFormDraftSaveInput) {
  return formSectionOf(
    authorReportSectionReadModelSchema.parse({
      ...server,
      version: request.version + 1,
      items: request.items,
      risks: request.risks.map((row) => ({
        ...row,
        id: crypto.randomUUID(),
      })),
      decisions: request.decisions.map((row) => ({
        ...row,
        id: crypto.randomUUID(),
        owner: server.authorName,
      })),
    }),
  );
}

function recordModel(section: ReportSectionReadModel): StatusOverviewModel {
  return {
    units: [
      ...section.projects.map((project) => ({
        kind: "product",
        id: project.projectId,
        key: `product:${project.projectId}`,
        name: project.projectName,
        historical: false,
      })),
      ...section.activities.map((activity) => ({
        kind: "activity",
        id: activity.activityId,
        key: `activity:${activity.activityId}`,
        name: activity.activityName,
        historical: false,
      })),
    ],
  } as unknown as StatusOverviewModel;
}

interface HarnessEnvironment {
  readonly server: ReportSectionReadModel;
  readonly writePort: InMemoryLeadFormWriteAdapter;
  readonly generation: ReturnType<typeof leadFormGenerationOf>;
  readonly refetchSection: () => Promise<unknown>;
}

function useHarnessDraft(
  { server, writePort, generation, refetchSection }: HarnessEnvironment,
  { readOnly, serverSection }: { readOnly: boolean; serverSection: ReportSectionReadModel },
): LeadFormDraftCore {
  return useLeadFormDraftCore({
    writePort,
    generation,
    serverSection,
    sectionIdForActions: server.reportSectionId,
    serverReadOnly: readOnly,
    refetchSection,
  });
}

function readyEditorOf(
  draft: LeadFormDraftCore,
  generation: HarnessEnvironment["generation"],
  {
    section,
    readOnly,
    scopeChanged,
  }: { section: ReportSectionReadModel; readOnly: boolean; scopeChanged: boolean },
): ReadyEditor {
  return {
    status: "ready",
    generation,
    draft: {
      ...draft,
      section,
      receiptScope: scopeChanged ? "new-activation" : draft.receiptScope,
    },
    view: {
      viewModel: { isReadOnly: readOnly, products: mapLeadProducts(section) },
    },
  } as unknown as ReadyEditor;
}

function useHarnessEditor(
  environment: HarnessEnvironment,
  {
    readOnly = false,
    unavailable = false,
    scopeChanged = false,
    serverSection = environment.server,
  }: EditorOptions,
): RecordEditorHookResult {
  const { server, generation } = environment;
  const draft = useHarnessDraft(environment, { readOnly, serverSection });
  const section = draft.draft ?? server;
  const editor = readyEditorOf(draft, generation, { section, readOnly, scopeChanged });
  const model = recordModel(section);
  const record = useOverviewRecordEditor(unavailable ? null : editor, model, {
    reportId: server.reportId,
    blocked: false,
  });
  return { record, draft, editor, model };
}

export function buildRecordEditorHarness(mutationFn?: MutationFn): RecordEditorHarnessResult {
  const server = makeDraftMergeSection();
  const reply = (request: LeadFormDraftSaveInput) => savedSection(server, request);
  const harness = buildAutosaveHarness({
    mutationFn: mutationFn ?? ((request) => Promise.resolve(reply(request))),
  });
  const environment: HarnessEnvironment = {
    server,
    writePort: harness.writePort,
    generation: leadFormGenerationOf(server),
    refetchSection: vi.fn().mockResolvedValue(undefined),
  };
  function useEditor(options: EditorOptions = {}) {
    return useHarnessEditor(environment, options);
  }
  return { ...harness, useEditor, server, reply };
}
