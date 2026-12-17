"use client";

import { type JSX, useState } from "react";

import { useTranslations } from "../../../../../../i18n/provider";
import {
  DraftStageMemoryProvider,
  DraftStageMemoryScopeProvider,
} from "../../../../../report-sections";
import { LeadFormEmptyState } from "../lead-form-empty-state";
import { LeadFormLoadError } from "../lead-form-load-error";
import { LeadFormLoaded } from "../lead-form-loaded-inputs/lead-form-loaded";
import { LeadFormSkeleton } from "../lead-form-loaded-inputs/lead-form-skeleton";
import { LeadStatusOverview } from "../lead-status-overview-2/lead-status-overview";
import { useLeadFormEditor } from "../use-lead-form-data/use-lead-form-editor";

interface LeadFormProps {
  // Explicit report id from `[reportId]`; bare-route redirect on UseLeadFormDataInput.
  readonly reportId?: string;
  readonly mode?: "overview" | "edit" | "slides";
  readonly redirectToCanonical?: boolean;
}

function LeadFormUnavailable() {
  const t = useTranslations("leadHeader");
  return (
    <LeadFormEmptyState
      titleId="lead-form-unavailable-title"
      title={t("page.formUnavailableTitle")}
    >
      <p role="status" className="text-sm text-[var(--color-foreground)]">
        {t("page.formUnavailableText")}
      </p>
      <p className="text-sm text-[var(--color-muted-foreground)]">
        {t("page.formUnavailableHint")}
      </p>
    </LeadFormEmptyState>
  );
}

function LeadFormEditor(
  props: Omit<LeadFormProps, "mode"> & {
    readonly mode: "edit" | "slides";
    readonly onSlidesEditorOpenChange: (open: boolean) => void;
  },
) {
  const t = useTranslations("leadHeader");
  const { onSlidesEditorOpenChange, ...input } = props;
  const editor = useLeadFormEditor(input);
  if (editor.status === "no-active") {
    return (
      <LeadFormEmptyState titleId="lead-form-no-active-title" title={t("page.noActiveTitle")}>
        <p role="status" className="text-sm text-[var(--color-foreground)]">
          {t("page.noActiveText")}
        </p>
      </LeadFormEmptyState>
    );
  }
  if (editor.status === "unavailable") return <LeadFormUnavailable />;
  if (editor.status === "error") {
    return <LeadFormLoadError isRetrying={editor.isRetrying} onRetry={editor.retry} />;
  }
  if (editor.status === "loading") {
    return <LeadFormSkeleton mode={props.mode} />;
  }
  return (
    <DraftStageMemoryProvider memory={editor.draft.stageMemory}>
      <LeadFormLoaded
        key={editor.generation}
        {...editor.view}
        onSlidesEditorOpenChange={onSlidesEditorOpenChange}
      />
    </DraftStageMemoryProvider>
  );
}

// The stage-memory scope lives above the view switch: Overview and the editor
// are different branches, but a view switch must not forget the open draft's
// remembered stage. Keying on the report starts another report empty.
//
// Browser Back from Slides gives mode "overview". An open Slides editor holds
// unsaved typed input, so its branch stays mounted (invisible, as Slides mode)
// until the editor closes; with none open, the branch unmounts as before. The
// editor branch keeps one slot in the fragment so React reuses it across the
// switch, and `invisible` rather than `hidden` keeps the editor's portaled
// dialogs, which live inside the deck, painted.
export function LeadForm({ mode = "edit", ...props }: LeadFormProps): JSX.Element {
  const [slidesEditorOpen, setSlidesEditorOpen] = useState(false);
  const overview = mode === "overview";
  return (
    <DraftStageMemoryScopeProvider key={props.reportId ?? "current-report"}>
      {overview && <LeadStatusOverview {...props} />}
      {(!overview || slidesEditorOpen) && (
        <div className={overview ? "invisible h-0 overflow-hidden" : "contents"}>
          <LeadFormEditor
            {...props}
            mode={overview ? "slides" : mode}
            onSlidesEditorOpenChange={setSlidesEditorOpen}
          />
        </div>
      )}
    </DraftStageMemoryScopeProvider>
  );
}
