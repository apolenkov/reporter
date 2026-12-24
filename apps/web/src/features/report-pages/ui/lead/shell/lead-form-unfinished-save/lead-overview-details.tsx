"use client";

import type { JSX } from "react";

import { useTranslations } from "../../../../../../i18n/provider";
import { LeadOverviewSupportSections } from "../../chrome/lead-form-toolbar-layout/lead-overview-support-sections";
import { LeadSubmitReadinessSummary } from "../../chrome/lead-form-toolbar-layout/lead-submit-readiness-summary";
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

function ReadinessHeading({ blocking }: { readonly blocking: number }) {
  const t = useTranslations("leadHeader");
  return (
    <summary className="min-h-11 cursor-pointer px-4 py-2 font-semibold">
      {t("readiness.title")}
      {blocking > 0 ? ` · ${t("readiness.toFix", { count: blocking })}` : ""}
    </summary>
  );
}

export function OverviewReadiness({
  editor,
  pendingInput,
  readiness,
  hasUnansweredPlans,
}: {
  readonly editor: ReadyEditor | null;
  readonly pendingInput: boolean;
  readonly readiness: ReadyEditor["view"]["submitReadiness"];
  readonly hasUnansweredPlans: boolean;
}): JSX.Element | null {
  if (!editor || (editor.view.viewModel.isReadOnly && !pendingInput)) return null;
  return (
    <details
      id="overview-readiness"
      tabIndex={-1}
      className="scroll-mt-2 rounded-lg border bg-card"
    >
      <ReadinessHeading blocking={readiness.blockingIssues.length} />
      <LeadSubmitReadinessSummary
        hasUnansweredPlans={hasUnansweredPlans}
        pendingInput={pendingInput}
        readiness={readiness}
        onSubmit={editor.view.writeActions.handleSubmit}
        showSubmitAction={false}
        showAutosaveStatus={false}
      />
    </details>
  );
}
