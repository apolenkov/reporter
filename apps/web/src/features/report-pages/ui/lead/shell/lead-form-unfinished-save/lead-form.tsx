"use client";

import { type JSX, useState } from "react";

import { NoPeriodState } from "../../../../../../shared/ui/feedback/page-state/report-states";
import {
  DraftStageMemoryProvider,
  DraftStageMemoryScopeProvider,
  UnsavedEditsPanel,
  UnsavedEditsScopeProvider,
} from "../../../../../report-sections";
import { LeadFormLoadError } from "../lead-form-load-error";
import { LeadFormLoaded } from "../lead-form-loaded-inputs/lead-form-loaded";
import { LeadFormSkeleton } from "../lead-form-loaded-inputs/lead-form-skeleton";
import { LeadFormUnavailable } from "../lead-form-unavailable";
import { LeadSlidesLoadError } from "../lead-slides-load-error";
import { LeadStatusOverview } from "../lead-status-overview-2/lead-status-overview";
import {
  type LeadFormEditorHandle,
  useLeadFormEditor,
} from "../use-lead-form-data/use-lead-form-editor";

interface LeadFormProps {
  // Explicit report id from `[reportId]`; bare-route redirect on UseLeadFormDataInput.
  readonly reportId?: string;
  readonly mode?: "overview" | "edit" | "slides";
  readonly redirectToCanonical?: boolean;
}

function LeadFormEditorBody({
  editor,
  mode,
  reportId,
  onSlidesEditorOpenChange,
}: {
  readonly editor: LeadFormEditorHandle;
  readonly mode: "edit" | "slides";
  readonly reportId?: string | undefined;
  readonly onSlidesEditorOpenChange: (open: boolean) => void;
}) {
  if (editor.status === "no-active") return <NoPeriodState />;
  if (editor.status === "unavailable") return <LeadFormUnavailable />;
  if (editor.status === "error") {
    if (mode === "slides") {
      return (
        <LeadSlidesLoadError
          reportId={reportId}
          isRetrying={editor.isRetrying}
          onRetry={editor.retry}
        />
      );
    }
    return <LeadFormLoadError isRetrying={editor.isRetrying} onRetry={editor.retry} />;
  }
  if (editor.status === "loading") {
    return <LeadFormSkeleton mode={mode} />;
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

function LeadFormEditor(
  props: Omit<LeadFormProps, "mode"> & {
    readonly mode: "edit" | "slides";
    // Overview is on screen and lists the unsaved edits itself.
    readonly behindOverview: boolean;
    readonly onSlidesEditorOpenChange: (open: boolean) => void;
  },
) {
  const { behindOverview, onSlidesEditorOpenChange, ...input } = props;
  const editor = useLeadFormEditor(input);
  return (
    <>
      {editor.unsavedEdits && !behindOverview && (
        <div className="mb-5">
          <UnsavedEditsPanel unsaved={editor.unsavedEdits} />
        </div>
      )}
      <LeadFormEditorBody
        editor={editor}
        mode={props.mode}
        reportId={props.reportId}
        onSlidesEditorOpenChange={onSlidesEditorOpenChange}
      />
    </>
  );
}

// The stage-memory scope lives above the view switch: Overview and the editor
// are different branches, but a view switch must not forget the open draft's
// remembered stage. Keying on the report starts another report empty. The scope
// of unsaved edits sits there too and keeps them by report section, so another
// report never lists them.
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
    <UnsavedEditsScopeProvider>
      <DraftStageMemoryScopeProvider key={props.reportId ?? "current-report"}>
        {overview && <LeadStatusOverview {...props} />}
        {(!overview || slidesEditorOpen) && (
          <div className={overview ? "invisible h-0 overflow-hidden" : "contents"}>
            <LeadFormEditor
              {...props}
              mode={overview ? "slides" : mode}
              behindOverview={overview}
              onSlidesEditorOpenChange={setSlidesEditorOpen}
            />
          </div>
        )}
      </DraftStageMemoryScopeProvider>
    </UnsavedEditsScopeProvider>
  );
}
