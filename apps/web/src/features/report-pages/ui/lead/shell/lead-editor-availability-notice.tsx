import type { JSX } from "react";

import { useTranslations } from "../../../../../i18n/provider";
import type { LeadFormEditorHandle } from "./use-lead-form-data/use-lead-form-editor";

type UnavailableStatus = Exclude<LeadFormEditorHandle["status"], "ready">;

function availabilityNoticeKey(
  status: UnavailableStatus,
):
  | "availability.error"
  | "availability.loading"
  | "availability.noActive"
  | "availability.notEditable" {
  if (status === "error") return "availability.error";
  if (status === "loading") return "availability.loading";
  if (status === "no-active") return "availability.noActive";
  return "availability.notEditable";
}

export function EditorAvailabilityNotice({
  editor,
}: {
  readonly editor: LeadFormEditorHandle;
}): JSX.Element | null {
  const t = useTranslations("leadHeader");
  if (editor.status === "ready") return null;
  const failed = editor.status === "error";
  return (
    <div
      role={failed ? "alert" : "status"}
      className="border-l-2 border-[var(--color-status-at-risk-border)] pl-3 text-sm text-[var(--color-muted-foreground)]"
    >
      <p>{t(availabilityNoticeKey(editor.status))}</p>
      {editor.status === "error" && (
        <button
          type="button"
          onClick={editor.retry}
          disabled={editor.isRetrying}
          className="mt-2 min-h-[var(--touch-target-min)] rounded-[var(--radius-sm)] px-2 text-[var(--color-primary)] underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)] disabled:opacity-50"
        >
          {editor.isRetrying ? t("availability.retryingEditing") : t("availability.retryEditing")}
        </button>
      )}
    </div>
  );
}
