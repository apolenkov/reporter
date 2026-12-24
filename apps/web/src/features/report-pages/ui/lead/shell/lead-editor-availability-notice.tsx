import { Button } from "@weeklyreport/ui/components/ui/button";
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
        <Button
          type="button"
          variant="link"
          size="touch"
          className="mt-2 px-2"
          busy={editor.isRetrying}
          onClick={editor.retry}
        >
          {editor.isRetrying ? t("availability.retryingEditing") : t("availability.retryEditing")}
        </Button>
      )}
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
    <div
      role="alert"
      className="space-y-2 border-l-2 border-[var(--color-status-at-risk-border)] pl-3 text-sm"
    >
      <p>{t("page.refreshWarning")}</p>
      <Button variant="link" size="sm" type="button" onClick={onRetry}>
        {t("page.retryOverview")}
      </Button>
    </div>
  );
}
