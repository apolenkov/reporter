import type { JSX } from "react";

import { useTranslations } from "../../../../../i18n/provider";
import { PageState } from "../../../../../shared/ui/feedback/page-state/page-state";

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
        label: isRetrying ? t("page.retrying") : t("page.retry"),
        retrying: isRetrying,
        onRetry,
      }}
    />
  );
}
