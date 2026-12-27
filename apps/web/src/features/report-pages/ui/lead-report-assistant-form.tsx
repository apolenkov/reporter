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

function AskButton({ isBusy, isEmpty }: { readonly isBusy: boolean; readonly isEmpty: boolean }) {
  const t = useTranslations("leadShell");
  return (
    <Button
      type="submit"
      size="touch"
      aria-label={isBusy ? t("assistant.searching") : t("assistant.ask")}
      disabled={isEmpty}
      busy={isBusy}
      replacesIcon
      data-testid="lead-report-assistant-submit"
    >
      {isBusy ? null : <ArrowRight className="size-4" aria-hidden="true" />}
    </Button>
  );
}

type QuestionRowProps = Omit<LeadReportAssistantFormProps, "onSubmit"> & {
  readonly questionId: string;
};

function QuestionRow({
  question,
  questionRef,
  questionId,
  isBusy,
  onQuestionChange,
}: QuestionRowProps) {
  const t = useTranslations("leadShell");
  return (
    <div className="flex items-end gap-2">
      <Textarea
        name="question"
        ref={questionRef}
        id={questionId}
        value={question}
        onChange={(event) => {
          onQuestionChange(event.target.value);
        }}
        placeholder={t("assistant.placeholder")}
        rows={3}
        maxLength={2000}
        disabled={isBusy}
        aria-busy={isBusy}
        className="resize-none"
        data-testid="lead-report-assistant-question"
      />
      <AskButton isBusy={isBusy} isEmpty={question.trim().length === 0} />
    </div>
  );
}

export function LeadReportAssistantForm({
  onSubmit,
  ...field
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
      <QuestionRow {...field} questionId={questionId} />
      <p className="mt-2 text-compact text-[var(--color-muted-foreground)]">
        {t("assistant.memoryNote")}
      </p>
    </form>
  );
}
