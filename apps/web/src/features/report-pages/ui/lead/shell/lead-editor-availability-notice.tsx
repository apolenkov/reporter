import type { JSX } from "react";

import type { LeadFormEditorHandle } from "./use-lead-form-data/use-lead-form-editor";

function availabilityNoticeMessage(status: LeadFormEditorHandle["status"]): string {
  if (status === "error") {
    return "Editing is temporarily unavailable. Overview remains read-only.";
  }
  if (status === "loading") {
    return "Loading editing controls… Overview is temporarily read-only.";
  }
  if (status === "no-active") {
    return "No active reporting period is available. Overview is read-only.";
  }
  return "This report section is not editable. Overview is read-only.";
}

export function EditorAvailabilityNotice({
  editor,
}: {
  readonly editor: LeadFormEditorHandle;
}): JSX.Element | null {
  if (editor.status === "ready") return null;
  const failed = editor.status === "error";
  return (
    <div
      role={failed ? "alert" : "status"}
      className="border-l-2 border-[var(--color-status-at-risk-border)] pl-3 text-sm text-[var(--color-muted-foreground)]"
    >
      <p>{availabilityNoticeMessage(editor.status)}</p>
      {editor.status === "error" && (
        <button
          type="button"
          onClick={editor.retry}
          disabled={editor.isRetrying}
          className="mt-2 min-h-[var(--touch-target-min)] rounded-[var(--radius-sm)] px-2 text-[var(--color-primary)] underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)] disabled:opacity-50"
        >
          {editor.isRetrying ? "Retrying editing…" : "Retry editing"}
        </button>
      )}
    </div>
  );
}
