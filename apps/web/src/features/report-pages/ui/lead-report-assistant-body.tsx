import type { ClarificationOption, ReportAssistantOutcome } from "@weeklyreport/shared";
import { Alert, AlertDescription, AlertTitle } from "@weeklyreport/ui/components/ui/alert";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { AlertCircle, LoaderCircle } from "lucide-react";
import type { JSX } from "react";

import { useTranslations } from "../../../i18n/provider";
import { LeadReportAssistantContent } from "./lead-report-assistant-content";

interface LeadReportAssistantBodyProps {
  readonly outcome: ReportAssistantOutcome | null;
  readonly isBusy: boolean;
  readonly isError: boolean;
  readonly showResult: boolean;
  readonly onClarification: (option: ClarificationOption) => void;
  readonly onEditQuestion: () => void;
  readonly onRetry: () => void;
}

function AssistantHint() {
  const t = useTranslations("leadShell");
  return (
    <p className="text-sm leading-6 text-[var(--color-muted-foreground)]">{t("assistant.hint")}</p>
  );
}

function AssistantBusy() {
  const t = useTranslations("leadShell");
  return (
    <div
      className="flex items-center gap-3 rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-surface-hover)] px-3 py-3 text-sm text-[var(--color-muted-foreground)]"
      role="status"
      data-testid="lead-report-assistant-busy"
    >
      <LoaderCircle
        className="size-4 animate-spin text-[var(--color-primary)] motion-reduce:animate-none"
        aria-hidden="true"
      />
      {t("assistant.reviewing")}
    </div>
  );
}

function AssistantFailure({ onRetry }: { readonly onRetry: () => void }) {
  const t = useTranslations("leadShell");
  return (
    <div className="space-y-3">
      <Alert variant="destructive">
        <AlertCircle aria-hidden="true" />
        <AlertTitle className="line-clamp-none">{t("assistant.errorTitle")}</AlertTitle>
        <AlertDescription>{t("assistant.errorDescription")}</AlertDescription>
      </Alert>
      <Button type="button" variant="outline" onClick={onRetry}>
        {t("assistant.tryAgain")}
      </Button>
    </div>
  );
}

export function LeadReportAssistantBody({
  outcome,
  isBusy,
  isError,
  showResult,
  onClarification,
  onEditQuestion,
  onRetry,
}: LeadReportAssistantBodyProps): JSX.Element {
  return (
    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5">
      <div className="space-y-5" aria-live="polite">
        {!showResult && !isBusy && <AssistantHint />}
        {isBusy && <AssistantBusy />}
        {isError && !isBusy && <AssistantFailure onRetry={onRetry} />}
        <LeadReportAssistantContent
          outcome={outcome}
          onClarification={onClarification}
          onEditQuestion={onEditQuestion}
          onRetry={onRetry}
        />
      </div>
    </div>
  );
}
