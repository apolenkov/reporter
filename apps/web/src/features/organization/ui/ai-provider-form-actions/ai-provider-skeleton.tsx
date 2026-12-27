import { Skeleton } from "@weeklyreport/ui/components/ui/sheet/skeleton";
import type { JSX, ReactNode } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { AiProviderSummarySkeleton } from "./ai-provider-state-summary";

export function AiProviderSkeleton({ error }: Readonly<{ error?: ReactNode }>): JSX.Element {
  const t = useTranslations("adminAi");
  return (
    <div className="grid" role={error ? undefined : "status"}>
      {error ? (
        <div className="col-start-1 row-start-1 self-start">{error}</div>
      ) : (
        <span className="sr-only">{t("loading")}</span>
      )}
      <div
        aria-hidden="true"
        className={`col-start-1 row-start-1 min-w-0 ${error ? "invisible opacity-0" : ""}`}
      >
        <div
          className="mb-4 border-b border-[var(--color-border)] pb-4"
          data-testid="ai-summary-placeholder"
        >
          <AiProviderSummarySkeleton />
        </div>
        <Skeleton data-testid="ai-neutral-placeholder" className="min-h-32" />
      </div>
    </div>
  );
}
