"use client";

import { SAFE_TEXT_MAX_LENGTH } from "@weeklyreport/shared";
import type { RefObject } from "react";
import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { RecordTextareaField } from "../../../../shared/ui/forms/record-textarea-field";
import type { ItemStatus } from "../../model/status-overview-next-step/types";

interface NextStepFieldProps {
  readonly value: string;
  readonly error: string | undefined;
  readonly status: ItemStatus;
  readonly onChange: (next: string) => void;
  readonly textareaRef?: RefObject<HTMLTextAreaElement | null> | undefined;
}

const PAUSED_NOTICE_ID = "item-next-step-paused-notice";

function PausedNotice(): JSX.Element {
  const t = useTranslations("leadOverview");
  return (
    <p id={PAUSED_NOTICE_ID} role="status" className="mt-2 text-compact text-muted-foreground">
      {t("fd.pc2")}
    </p>
  );
}

// A next step is a separate carry-over commitment, never a rewrite of the
// current-period result in Description.
export function NextStepField({
  value,
  error,
  status,
  onChange,
  textareaRef,
}: NextStepFieldProps): JSX.Element {
  const t = useTranslations("leadOverview");
  const isPaused = status === "paused";
  return (
    <div className="min-w-0">
      <RecordTextareaField
        id="item-next-step"
        label={t("fd.nso")}
        value={value}
        onChange={onChange}
        error={error}
        minHeightPx={72}
        textareaRef={textareaRef}
        characterLimit={SAFE_TEXT_MAX_LENGTH}
        describedBy={isPaused ? PAUSED_NOTICE_ID : undefined}
        fill={false}
      />
      {isPaused && <PausedNotice />}
    </div>
  );
}
