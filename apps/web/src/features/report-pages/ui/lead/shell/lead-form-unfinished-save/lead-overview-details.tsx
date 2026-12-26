"use client";

import type { JSX } from "react";

import { LeadOverviewSupportSections } from "../../chrome/lead-form-toolbar-layout/lead-overview-support-sections";
import type { LeadFormEditorHandle } from "../use-lead-form-data/use-lead-form-editor";

type ReadyEditor = Extract<LeadFormEditorHandle, { status: "ready" }>;

export function LeadOverviewDetails({
  editor,
  pendingInput,
}: {
  readonly editor: ReadyEditor | null;
  readonly pendingInput: boolean;
}): JSX.Element | null {
  if (!editor) return null;
  const { view } = editor;
  const serverSection = view.data.byPeriodData?.section;
  if (!serverSection) return null;
  return (
    <div id="report-details" tabIndex={-1} className="min-w-0 space-y-3">
      <LeadOverviewSupportSections
        viewModel={view.viewModel}
        actions={view.draftActions}
        draftSection={editor.draft.section}
        serverSection={serverSection}
        groupExpanded={false}
        recordVisibility={view.data.recordVisibility}
        visibilityHydrated={view.data.visibilityHydrated}
        crossAuthorEntries={view.data.crossAuthors}
        pendingInput={pendingInput}
      />
    </div>
  );
}
