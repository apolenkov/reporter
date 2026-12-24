"use client";

import { type JSX, useState } from "react";

import { useHydratedClient } from "../../../../../../shared/hooks/browser/use-hydrated-client";
import {
  NoPeriodState,
  ReportNotFoundState,
} from "../../../../../../shared/ui/feedback/page-state/report-states";
import {
  DraftStageMemoryProvider,
  DraftStageMemoryScopeProvider,
  UnsavedEditsPanel,
  UnsavedEditsScopeProvider,
} from "../../../../../report-sections";
import { useSlidesPreload } from "../../../../../slides";
import {
  LeadFormLoadError,
  LeadFormSharedContentError,
  LeadFormStaleNotice,
} from "../lead-form-load-error";
import { LeadFormLoaded } from "../lead-form-loaded-inputs/lead-form-loaded";
import { LeadFormSkeleton } from "../lead-form-loaded-inputs/skeletons/lead-form-skeleton";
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

function LeadFormReadyBody({
  editor,
  behindOverview,
  onSlidesEditorOpenChange,
}: {
  readonly editor: Extract<LeadFormEditorHandle, { status: "ready" }>;
  readonly behindOverview: boolean;
  readonly onSlidesEditorOpenChange: (open: boolean) => void;
}) {
  return (
    <>
      <LeadFormStaleNotice stale={behindOverview ? null : editor.stale} />
      <LeadFormSharedContentError query={behindOverview ? null : editor.foreignContentFailure} />
      <DraftStageMemoryProvider memory={editor.draft.stageMemory}>
        <LeadFormLoaded
          key={editor.generation}
          {...editor.view}
          hasStaleNotice={Boolean(editor.stale)}
          onSlidesEditorOpenChange={onSlidesEditorOpenChange}
        />
      </DraftStageMemoryProvider>
    </>
  );
}

function NoActiveBody({
  stale,
  behindOverview,
}: {
  readonly stale: Extract<LeadFormEditorHandle, { status: "no-active" }>["stale"];
  readonly behindOverview: boolean;
}) {
  return (
    <>
      <LeadFormStaleNotice stale={behindOverview ? null : stale} />
      <NoPeriodState />
    </>
  );
}

function UnavailableBody({ isActiveReport }: { readonly isActiveReport: boolean }) {
  return isActiveReport ? <LeadFormUnavailable /> : <ReportNotFoundState />;
}

function LeadFormErrorBody({
  editor,
  mode,
  reportId,
}: {
  readonly editor: Extract<LeadFormEditorHandle, { status: "error" }>;
  readonly mode: "edit" | "slides";
  readonly reportId: string | undefined;
}) {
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

interface LeadFormEditorBodyProps {
  readonly editor: LeadFormEditorHandle;
  readonly mode: "edit" | "slides";
  readonly reportId?: string | undefined;
  readonly behindOverview: boolean;
  readonly onSlidesEditorOpenChange: (open: boolean) => void;
}

function LeadFormEditorBody(props: LeadFormEditorBodyProps) {
  const { editor, mode, behindOverview } = props;
  if (editor.status === "no-active") {
    return <NoActiveBody stale={editor.stale} behindOverview={behindOverview} />;
  }
  if (editor.status === "unavailable") {
    return <UnavailableBody isActiveReport={editor.isActiveReport} />;
  }
  if (editor.status === "error") {
    return <LeadFormErrorBody editor={editor} mode={mode} reportId={props.reportId} />;
  }
  if (editor.status === "loading") {
    return <LeadFormSkeleton mode={mode} />;
  }
  return (
    <LeadFormReadyBody
      editor={editor}
      behindOverview={behindOverview}
      onSlidesEditorOpenChange={props.onSlidesEditorOpenChange}
    />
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
        behindOverview={behindOverview}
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
  const hydrated = useHydratedClient();
  // Here and not in the editor: the overview, where a reporter starts, does not mount the editor.
  useSlidesPreload("lead");
  return (
    <UnsavedEditsScopeProvider>
      <DraftStageMemoryScopeProvider key={props.reportId ?? "current-report"}>
        {/* The server page shows the form before its scripts work: text typed then would be lost. */}
        <div className="contents" inert={!hydrated}>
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
        </div>
      </DraftStageMemoryScopeProvider>
    </UnsavedEditsScopeProvider>
  );
}
