import { Button } from "@weeklyreport/ui/components/ui/button";
import { Textarea } from "@weeklyreport/ui/components/ui/forms/controls";
import { ArrowRight } from "lucide-react";
import { type JSX, type RefObject, type SyntheticEvent, useId } from "react";

import { useTranslations } from "../../../i18n/provider";

interface LeadReportAssistantFormProps {
  readonly question: string;
  readonly questionRef: RefObject<HTMLTextAreaElement | null>;
  readonly isBusy: boolean;
  readonly onQuestionChange: (question: string) => void;
  readonly onSubmit: (event: SyntheticEvent<HTMLFormElement>) => void;
}

export function LeadReportAssistantForm({
  question,
  questionRef,
  isBusy,
  onQuestionChange,
  onSubmit,
}: LeadReportAssistantFormProps): JSX.Element {
  const t = useTranslations("leadShell");
  const questionId = useId();

  return (
    <form
      onSubmit={onSubmit}
      className="border-t border-[var(--color-border)] bg-[var(--color-surface-hover)] px-5 py-4"
    >
      <label
        htmlFor={questionId}
        className="mb-2 block text-xs font-semibold uppercase tracking-[0.16em] text-[var(--color-muted-foreground)]"
      >
        {t("assistant.yourQuestion")}
      </label>
      <div className="flex items-end gap-2">
        <Textarea
          name="question"
          ref={questionRef}
          id={questionId}
          value={question}
          onChange={(event) => onQuestionChange(event.target.value)}
          placeholder={t("assistant.placeholder")}
          rows={3}
          maxLength={2000}
          disabled={isBusy}
          aria-busy={isBusy}
          className="resize-none"
          data-testid="lead-report-assistant-question"
        />
        <Button
          type="submit"
          size="touch"
          aria-label={isBusy ? t("assistant.searching") : t("assistant.ask")}
          disabled={question.trim().length === 0}
          busy={isBusy}
          data-testid="lead-report-assistant-submit"
        >
          {isBusy ? null : <ArrowRight className="size-4" aria-hidden="true" />}
        </Button>
      </div>
      <p className="mt-2 text-compact text-[var(--color-muted-foreground)]">
        {t("assistant.memoryNote")}
      </p>
    </form>
  );
}
