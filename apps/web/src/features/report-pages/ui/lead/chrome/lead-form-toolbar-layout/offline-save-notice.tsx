"use client";

import { WifiOff } from "lucide-react";
import type { JSX } from "react";

import { useTranslations } from "../../../../../../i18n/provider";
import { useIsOnline } from "../../../../../../shared/lib/query/use-is-online";

// Header twin of the Overview's offline status; pages that announce autosave
// in their own live region skip it.
export function OfflineSaveNotice({ saving }: { readonly saving: boolean }): JSX.Element | null {
  const t = useTranslations("leadHeader");
  const online = useIsOnline();
  if (online || !saving) return null;
  return (
    <span
      role="status"
      aria-live="polite"
      className="inline-flex items-center gap-1 rounded-[var(--radius-pill)] bg-[var(--color-status-blocked-bg)] px-2.5 py-1 text-xs font-semibold text-[var(--color-destructive)]"
    >
      <WifiOff aria-hidden="true" className="size-3" />
      {t("autosave.offlineStatus")}
    </span>
  );
}
