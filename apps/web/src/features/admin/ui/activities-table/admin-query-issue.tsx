"use client";

import { RefreshCw } from "lucide-react";
import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";

interface AdminQueryIssueProps {
  readonly description: string;
  readonly onRetry: () => void;
}

export function AdminQueryIssue({ description, onRetry }: AdminQueryIssueProps): JSX.Element {
  const t = useTranslations("adminCore");
  const common = useTranslations("common");
  return (
    <section
      className="flex flex-col gap-4 rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-surface-empty)] p-5"
      role="alert"
    >
      <div className="space-y-1">
        <h2 className="section-title">{t("shell.queryIssueTitle")}</h2>
        <p className="text-sm text-[var(--color-muted-foreground)]">{description}</p>
      </div>
      <button
        type="button"
        onClick={onRetry}
        className="btn-press inline-flex min-h-[var(--touch-target-min)] w-fit items-center gap-2 rounded-[var(--radius-pill)] bg-[var(--color-brand-accent)] px-4 py-2 text-sm font-semibold text-[var(--color-primary-foreground)] hover:bg-[var(--color-primary)]"
      >
        <RefreshCw aria-hidden="true" className="h-4 w-4" />
        {common("actions.retry")}
      </button>
    </section>
  );
}
