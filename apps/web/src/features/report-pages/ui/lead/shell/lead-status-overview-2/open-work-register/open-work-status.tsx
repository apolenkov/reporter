import { ErrorState } from "@weeklyreport/ui/components/ui/data/states";
import type { JSX } from "react";

import { useTranslations } from "../../../../../../../i18n/provider";
import { QuietStaleLine } from "../../../../../../../shared/ui/feedback/stale-data/quiet-stale-line";
import type { OpenWorkRegisterQuery } from "../../use-open-work-register/use-open-work-register";

interface OpenWorkErrorProps {
  readonly error: string;
  readonly onRetry: () => void;
  readonly quiet: boolean;
}

// Under the page's notice its retry repeats this read too: the register keeps
// its reason on screen but adds no second alert and no second Retry.
function OpenWorkError(props: OpenWorkErrorProps) {
  const t = useTranslations("leadRecords");
  if (props.quiet)
    return (
      <p role="status" className="pb-3 text-sm text-[var(--color-muted-foreground)]">
        {props.error}
      </p>
    );
  return (
    <ErrorState
      size="compact"
      className="border-0 px-0"
      title={props.error}
      retryLabel={t("overview.openWork.retry")}
      onRetry={props.onRetry}
    />
  );
}

interface OpenWorkStatusProps {
  readonly query: OpenWorkRegisterQuery;
  readonly quiet: boolean;
}

export function OpenWorkStatus({ query, quiet }: OpenWorkStatusProps): JSX.Element {
  const t = useTranslations("leadRecords");
  return (
    <>
      {query.isLoading ? (
        <p role="status" className="py-3 text-sm text-[var(--color-muted-foreground)]">
          {t("overview.openWork.loading")}
        </p>
      ) : null}
      {query.error ? (
        <OpenWorkError quiet={quiet} error={query.error} onRetry={query.retry} />
      ) : null}
      <QuietStaleLine stale={query.stale} onRetry={query.retry} />
    </>
  );
}
