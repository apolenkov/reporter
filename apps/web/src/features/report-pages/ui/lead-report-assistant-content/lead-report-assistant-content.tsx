import type {
  ClarificationOption,
  RecordOmissionSummary,
  ReportAssistantOutcome,
  SourceCitation,
} from "@weeklyreport/shared";
import { Alert, AlertDescription, AlertTitle } from "@weeklyreport/ui/components/ui/alert";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { AlertCircle, ArrowRight } from "lucide-react";
import Link from "next/link";
import type { JSX } from "react";

import { type AppTranslator, useAppLocale, useTranslations } from "../../../../i18n/provider";
import { assistantOmissionNote } from "../../../../shared/lib/format/record-omission-text";
import { LEAD_REPORT_ROUTE } from "../../../../shared/ui/navigation/nav-links/nav-links";
import { LeadReportAssistantMarkdown } from "./lead-report-assistant-markdown";

type AssistantOutcome = Exclude<ReportAssistantOutcome, { kind: "ok" }>;

type OutcomeAction = Readonly<{
  kind: "edit" | "retry";
  key:
    | "assistant.editQuestion"
    | "assistant.askAnother"
    | "assistant.narrowQuestion"
    | "assistant.checkAgain"
    | "assistant.tryAgain";
}>;

const RETRY_ACTION: OutcomeAction = { kind: "retry", key: "assistant.tryAgain" };

const OUTCOME_ACTION: Record<AssistantOutcome["kind"], OutcomeAction | null> = {
  invalid_plan: { kind: "edit", key: "assistant.editQuestion" },
  no_results: { kind: "edit", key: "assistant.askAnother" },
  result_set_too_large: { kind: "edit", key: "assistant.narrowQuestion" },
  ai_not_configured: { kind: "edit", key: "assistant.editQuestion" },
  semantic_index_pending: { kind: "retry", key: "assistant.checkAgain" },
  provider_unavailable: RETRY_ACTION,
  provider_response_incomplete: RETRY_ACTION,
  resource_limited: RETRY_ACTION,
  clarification_required: null,
};

type GuidanceKey =
  | "assistant.guidance.invalidPlan"
  | "assistant.guidance.noResults"
  | "assistant.guidance.tooLarge"
  | "assistant.guidance.checkAgain"
  | "assistant.guidance.tryAgain"
  | "assistant.guidance.incomplete"
  | "assistant.guidance.resourceLimited"
  | "assistant.guidance.notConfigured";

const GUIDANCE_KEY: Record<
  Exclude<AssistantOutcome["kind"], "clarification_required">,
  GuidanceKey
> = {
  invalid_plan: "assistant.guidance.invalidPlan",
  no_results: "assistant.guidance.noResults",
  result_set_too_large: "assistant.guidance.tooLarge",
  provider_unavailable: "assistant.guidance.tryAgain",
  provider_response_incomplete: "assistant.guidance.incomplete",
  ai_not_configured: "assistant.guidance.notConfigured",
  resource_limited: "assistant.guidance.resourceLimited",
  semantic_index_pending: "assistant.guidance.checkAgain",
};

const citationHref = (citation: SourceCitation): string =>
  `${LEAD_REPORT_ROUTE}/${encodeURIComponent(citation.reportId)}`;

// Said with an answer and with none, so an empty answer never reads as proof
// that nothing exists (openspec: search-contract-precision).
function AssistantOmissionNote({
  coverage,
}: {
  readonly coverage: RecordOmissionSummary;
}): JSX.Element | null {
  const t = useTranslations("leadShell");
  const locale = useAppLocale();
  const note = assistantOmissionNote(coverage, locale);
  return note === null ? null : (
    <p
      role="note"
      aria-label={t("assistant.omissionAria")}
      className="text-sm text-[var(--color-muted-foreground)]"
    >
      {note}
    </p>
  );
}

const OUTCOME_MESSAGE_KEY = {
  invalid_plan: "assistant.messages.invalidPlan",
  no_results: "assistant.messages.noResults",
  result_set_too_large: "assistant.messages.tooLarge",
  provider_unavailable: "assistant.messages.providerUnavailable",
  provider_response_incomplete: "assistant.messages.incomplete",
  ai_not_configured: "assistant.messages.notConfigured",
  resource_limited: "assistant.messages.resourceLimited",
  semantic_index_pending: "assistant.messages.indexPending",
} as const;

type AssistantMessageOutcome = Exclude<AssistantOutcome, { kind: "clarification_required" }>;

const REFUSAL_KINDS = new Set<AssistantMessageOutcome["kind"]>([
  "invalid_plan",
  "provider_unavailable",
  "provider_response_incomplete",
  "ai_not_configured",
  "resource_limited",
]);

function outcomeMessage(outcome: AssistantMessageOutcome, t: AppTranslator<"leadShell">): string {
  if (outcome.kind === "provider_unavailable" && outcome.rateLimit) {
    return t("assistant.messages.rateLimit", {
      duration: t("assistant.seconds", { count: outcome.rateLimit.retryAfterSeconds }),
    });
  }
  if (outcome.kind === "resource_limited") {
    return t("assistant.messages.resourceLimited", {
      duration: t("assistant.seconds", { count: outcome.retryAfterSeconds }),
    });
  }
  return t(OUTCOME_MESSAGE_KEY[outcome.kind]);
}

function AssistantOutcomeMessage({
  outcome,
}: {
  readonly outcome: AssistantMessageOutcome;
}): JSX.Element {
  const t = useTranslations("leadShell");
  const role = REFUSAL_KINDS.has(outcome.kind) ? "alert" : "status";
  return (
    <Alert role={role} className="border-[var(--color-border)] bg-[var(--color-surface-hover)]">
      <AlertCircle className="text-[var(--color-primary)]" aria-hidden="true" />
      <AlertTitle className="line-clamp-none">{outcomeMessage(outcome, t)}</AlertTitle>
      <AlertDescription>
        <span className="text-[var(--color-muted-foreground)]">
          {t(GUIDANCE_KEY[outcome.kind])}
        </span>
      </AlertDescription>
    </Alert>
  );
}

function ClarificationButton({
  option,
  onSelect,
}: {
  readonly option: ClarificationOption;
  readonly onSelect: (option: ClarificationOption) => void;
}): JSX.Element {
  return (
    <Button
      type="button"
      variant="outline"
      className="h-auto min-h-11 justify-between whitespace-normal px-3 py-2 text-left"
      onClick={() => {
        onSelect(option);
      }}
    >
      <span>{option.label}</span>
      <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
    </Button>
  );
}

function ClarificationOptions({
  options,
  total,
  truncated,
  onSelect,
}: {
  readonly options: readonly ClarificationOption[];
  readonly total: number;
  readonly truncated: boolean;
  readonly onSelect: (option: ClarificationOption) => void;
}): JSX.Element {
  const t = useTranslations("leadShell");
  return (
    <div className="space-y-3">
      <p className="text-sm text-[var(--color-muted-foreground)]">{t("assistant.clarification")}</p>
      <div className="grid gap-2">
        {options.map((option) => (
          <ClarificationButton key={option.token} option={option} onSelect={onSelect} />
        ))}
      </div>
      {truncated && (
        <p className="text-sm text-[var(--color-muted-foreground)]">
          {t("assistant.clarificationTruncated", { shown: options.length, total })}
        </p>
      )}
    </div>
  );
}

function SourceLink({ citation }: { readonly citation: SourceCitation }): JSX.Element {
  return (
    <Link
      href={citationHref(citation)}
      className="rounded-[var(--radius)] border border-[var(--color-border)] px-3 py-2 text-sm transition-colors hover:border-[var(--color-primary)] hover:bg-[var(--color-surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]"
    >
      <span className="font-semibold text-[var(--color-primary)]">{citation.sourceId}</span>
      <span className="ml-2 text-[var(--color-foreground)]">
        {citation.periodLabel} · {citation.subjectName}
      </span>
    </Link>
  );
}

function AssistantSources({
  citations,
}: {
  readonly citations: readonly SourceCitation[];
}): JSX.Element | null {
  const t = useTranslations("leadShell");
  if (citations.length === 0) return null;
  return (
    <section aria-labelledby="report-assistant-sources" className="space-y-2">
      <h3
        id="report-assistant-sources"
        className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--color-muted-foreground)]"
      >
        {t("assistant.sources")}
      </h3>
      <div className="grid gap-2">
        {citations.map((citation) => (
          <SourceLink key={citation.sourceId} citation={citation} />
        ))}
      </div>
    </section>
  );
}

function AssistantAnswer({
  outcome,
}: {
  readonly outcome: Extract<ReportAssistantOutcome, { kind: "ok" }>;
}): JSX.Element {
  const t = useTranslations("leadShell");
  return (
    <div className="space-y-5">
      <LeadReportAssistantMarkdown markdown={outcome.answerMarkdown} />
      {(outcome.metadata.truncated || outcome.metadata.insufficientEvidence) && (
        <Alert className="border-[var(--color-border)] bg-[var(--color-surface-hover)]">
          <AlertCircle className="text-[var(--color-primary)]" aria-hidden="true" />
          <AlertTitle>
            {outcome.metadata.insufficientEvidence
              ? t("assistant.insufficientTitle")
              : t("assistant.boundedTitle")}
          </AlertTitle>
          <AlertDescription>
            {outcome.metadata.insufficientEvidence
              ? t("assistant.insufficientDescription")
              : t("assistant.boundedDescription")}
          </AlertDescription>
        </Alert>
      )}
      <AssistantSources citations={outcome.citations} />
      <AssistantOmissionNote coverage={outcome.coverage} />
    </div>
  );
}

interface OutcomeHandlers {
  readonly onEditQuestion: () => void;
  readonly onRetry: () => void;
}

function AssistantRefusal({
  outcome,
  onEditQuestion,
  onRetry,
}: OutcomeHandlers & { readonly outcome: AssistantMessageOutcome }): JSX.Element {
  const t = useTranslations("leadShell");
  const action = OUTCOME_ACTION[outcome.kind];
  return (
    <div className="space-y-3">
      <AssistantOutcomeMessage outcome={outcome} />
      {outcome.kind === "no_results" && <AssistantOmissionNote coverage={outcome.coverage} />}
      {action && (
        <Button
          type="button"
          variant="outline"
          onClick={action.kind === "retry" ? onRetry : onEditQuestion}
        >
          {t(action.key)}
        </Button>
      )}
    </div>
  );
}

export function LeadReportAssistantContent({
  outcome,
  onClarification,
  onEditQuestion,
  onRetry,
}: OutcomeHandlers & {
  readonly outcome: ReportAssistantOutcome | null;
  readonly onClarification: (option: ClarificationOption) => void;
}): JSX.Element | null {
  if (outcome?.kind === "ok") return <AssistantAnswer outcome={outcome} />;
  if (outcome?.kind === "clarification_required") {
    return (
      <ClarificationOptions
        options={outcome.options}
        total={outcome.total}
        truncated={outcome.truncated}
        onSelect={onClarification}
      />
    );
  }
  if (!outcome) return null;
  return <AssistantRefusal outcome={outcome} onEditQuestion={onEditQuestion} onRetry={onRetry} />;
}
