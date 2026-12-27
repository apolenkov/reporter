import type { ComponentProps, JSX } from "react";

import { useTranslations } from "../../../../../i18n/provider";
import { PageState } from "../../../../../shared/ui/feedback/page-state/page-state";
import { LoadProblem } from "../../../../../shared/ui/feedback/stale-data/load-problem";
import { StaleDataNotice } from "../../../../../shared/ui/feedback/stale-data/stale-data-notice";
import type { LeadFormStaleReads } from "./use-lead-form-data/use-lead-form-required-reads";

interface LeadFormLoadErrorProps {
  readonly isRetrying: boolean;
  readonly onRetry: () => void;
}

export function LeadFormLoadError({ isRetrying, onRetry }: LeadFormLoadErrorProps): JSX.Element {
  const t = useTranslations("leadHeader");
  return (
    <PageState
      title={t("page.loadErrorTitle")}
      description={t("page.loadErrorText")}
      retry={{
        label: t("page.retry"),
        pendingLabel: t("page.retrying"),
        retrying: isRetrying,
        onRetry,
      }}
    />
  );
}

/** The co-authors' records did not load: the rest of the form stays usable. */
export function LeadFormSharedContentError({
  query,
}: {
  readonly query: ComponentProps<typeof LoadProblem>["query"] | null | undefined;
}): JSX.Element | null {
  const t = useTranslations("leadShell");
  if (!query) return null;
  return (
    <div className="mb-5">
      <LoadProblem query={query} title={t("queries.failedCoOwnerContent")} />
    </div>
  );
}

/** A failed refresh keeps what is loaded: one notice above it for all the reads. */
export function LeadFormStaleNotice({
  stale,
}: {
  readonly stale: LeadFormStaleReads | null | undefined;
}): JSX.Element | null {
  if (!stale) return null;
  return (
    <div className="mb-5">
      <StaleDataNotice
        updatedAt={stale.updatedAt}
        retrying={stale.isRetrying}
        onRetry={() => {
          void stale.retry();
        }}
      />
    </div>
  );
}
