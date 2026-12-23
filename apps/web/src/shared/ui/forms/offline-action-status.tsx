"use client";

import type { JSX } from "react";

import { useTranslations } from "../../../i18n/provider";
import { useIsOnline } from "../../lib/query/use-is-online";

// A pending mutation paused by a lost connection explains itself next to the
// action; the online signal is the same one TanStack uses to pause it.
export function OfflineActionStatus({
  pending,
}: {
  readonly pending: boolean;
}): JSX.Element | null {
  const t = useTranslations("common");
  const isOnline = useIsOnline();
  if (!pending || isOnline) return null;
  return (
    <p
      role="status"
      aria-live="polite"
      className="mt-2 rounded-md border border-[var(--color-border)] bg-[var(--color-surface-hover)] px-3 py-2 text-sm text-[var(--color-foreground)]"
    >
      {t("confirmation.offline")}
    </p>
  );
}
