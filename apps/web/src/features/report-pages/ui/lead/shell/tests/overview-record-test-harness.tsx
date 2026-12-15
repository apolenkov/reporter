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

export function buildRecordEditorHarness(
  mutationFn?: NonNullable<Parameters<typeof buildAutosaveHarness>[0]>["mutationFn"],
): RecordEditorHarnessResult {
  const server = makeDraftMergeSection();
  const reply = (request: LeadFormDraftSaveInput) =>
    formSectionOf(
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
  const harness = buildAutosaveHarness({
    mutationFn: mutationFn ?? ((request) => Promise.resolve(reply(request))),
  });
  const refetchSection = vi.fn().mockResolvedValue(undefined);
  const generation = leadFormGenerationOf(server);
  function useEditor({
    readOnly = false,
    unavailable = false,
    scopeChanged = false,
    serverSection = server,
  } = {}) {
    const draft = useLeadFormDraftCore({
      writePort: harness.writePort,
      generation,
      serverSection,
      sectionIdForActions: server.reportSectionId,
      serverReadOnly: readOnly,
      refetchSection,
    });
    const section = draft.draft ?? server;
    const editor = {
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
    const model = {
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
    const record = useOverviewRecordEditor(
      unavailable ? null : editor,
      model,
      server.reportId,
      false,
    );
    return { record, draft, editor, model };
  }
  return { ...harness, useEditor, server, reply };
}
