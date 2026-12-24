"use client";

import { Circle, CircleCheck, type LucideIcon, RefreshCw, TriangleAlert } from "lucide-react";
import type { JSX } from "react";

import { useAppLocale, useTranslations } from "../../../../../../i18n/provider";
import { useOrganizationTimeZone } from "../../../../../../shared/lib/auth/session-provider";
import { formatAutosaveLabel } from "../format-autosave-label";
import type { LeadCompletionActionContract } from "../lead-completion-actions";

type HeaderAutosave = LeadCompletionActionContract["autosave"];

// Decorative state icons are aria-hidden so screen readers get the words only.
const AUTOSAVE_ICON: Partial<Record<HeaderAutosave["state"], LucideIcon>> = {
  saving: RefreshCw,
  pending: Circle,
  error: TriangleAlert,
};

function AutosaveBadge({ autosave }: { readonly autosave: HeaderAutosave }) {
  const locale = useAppLocale();
  const timeZone = useOrganizationTimeZone();
  const toneClassName =
    autosave.state === "error"
      ? "bg-[var(--color-status-blocked-bg)] text-[var(--color-destructive)]"
      : "bg-[var(--color-success)] text-[var(--color-primary)]";

  const Icon = AUTOSAVE_ICON[autosave.state];

  return (
    <span
      role="status"
      className={`inline-flex items-center gap-1 rounded-[var(--radius-pill)] px-2.5 py-1 text-xs font-semibold ${toneClassName}`}
    >
      {Icon ? <Icon aria-hidden="true" className="size-3" /> : null}
      {formatAutosaveLabel(autosave, locale, timeZone)}
    </span>
  );
}

function SubmittedBadge() {
  const t = useTranslations("leadHeader");
  return (
    <span className="inline-flex items-center gap-1 rounded-[var(--radius-pill)] bg-[var(--color-success)] px-2.5 py-1 text-xs font-semibold text-[var(--color-brand-accent)]">
      <CircleCheck aria-hidden="true" className="size-3" />
      {t("header.submitted")}
    </span>
  );
}

interface HeaderStatusBadgeProps {
  readonly pendingInput?: boolean | undefined;
  readonly isSubmitted: boolean;
  readonly isReadOnly: boolean;
  readonly autosave: HeaderAutosave;
}

export function HeaderStatusBadge({
  isSubmitted,
  isReadOnly,
  autosave,
  pendingInput,
}: HeaderStatusBadgeProps): JSX.Element {
  const t = useTranslations("leadHeader");
  // Light-teal success badge reads as progress, not a locked signal.
  if (isSubmitted) return <SubmittedBadge />;
  if (isReadOnly) {
    return (
      <span className="inline-flex items-center gap-1 rounded-[var(--radius-pill)] bg-[var(--color-muted)] px-2.5 py-1 text-xs font-semibold text-[var(--color-muted-foreground)]">
        {t("header.readOnly")}
      </span>
    );
  }
  // A locked section outranks an open update: its badge must not read as editable.
  if (pendingInput) {
    return (
      <span className="text-xs font-medium text-[var(--color-muted-foreground)]">
        {t("header.unsavedUpdate")}
      </span>
    );
  }
  return <AutosaveBadge autosave={autosave} />;
}
