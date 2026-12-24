import { ErrorState } from "@weeklyreport/ui/components/ui/data/states";
import type { JSX } from "react";

import { useTranslations } from "../../../../../i18n/provider";
import type { LeadFormEditorHandle } from "./use-lead-form-data/use-lead-form-editor";

type UnavailableStatus = Exclude<LeadFormEditorHandle["status"], "ready">;

function availabilityNoticeKey(
  status: Exclude<UnavailableStatus, "error">,
): "availability.loading" | "availability.noActive" | "availability.notEditable" {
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
  if (editor.status === "error") {
    return (
      <ErrorState
        size="compact"
        title={t("availability.error")}
        retryLabel={
          editor.isRetrying ? t("availability.retryingEditing") : t("availability.retryEditing")
        }
        retrying={editor.isRetrying}
        onRetry={editor.retry}
      />
    );
  }
  return (
    <div
      role="status"
      className="border-l-2 border-[var(--color-status-at-risk-border)] pl-3 text-sm text-[var(--color-muted-foreground)]"
    >
      <p>{t(availabilityNoticeKey(editor.status))}</p>
    </div>
  );
}

export function OverviewRefreshWarning({
  failed,
  onRetry,
}: {
  readonly failed: boolean;
  readonly onRetry: () => void;
}): JSX.Element | null {
  const t = useTranslations("leadHeader");
  if (!failed) return null;
  return (
    <ErrorState
      size="compact"
      title={t("page.refreshWarning")}
      retryLabel={t("page.retryOverview")}
      onRetry={onRetry}
    />
  );
}
