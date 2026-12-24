"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { useHydratedClient } from "../../../../shared/hooks/browser/use-hydrated-client";

// "review" surfaces comment composers and section verdicts; offered only when
// the caller can review at least one section.
export type ReviewMode = "read" | "review";

const SEGMENTS: readonly { value: ReviewMode; labelKey: "modeRead" | "modeReview" }[] = [
  { value: "read", labelKey: "modeRead" },
  { value: "review", labelKey: "modeReview" },
];

// A switch of two on a phone, underlined tabs beside the scope tabs when wide.
const MODE_CLASS =
  "min-h-[var(--touch-target-min)] rounded-[var(--radius-sm)] px-4 text-sm text-[var(--color-muted-foreground)] aria-pressed:bg-[var(--color-muted)] aria-pressed:font-semibold aria-pressed:text-[var(--color-foreground)] md:rounded-none md:border-b-2 md:border-transparent md:px-0 md:aria-pressed:border-[var(--color-brand-accent)] md:aria-pressed:bg-transparent";

interface ReviewModeToggleProps {
  readonly value: ReviewMode;
  readonly onChange: (next: ReviewMode) => void;
}

export function ReviewModeToggle({ value, onChange }: ReviewModeToggleProps): JSX.Element {
  const t = useTranslations("leadRecords");
  const hydrated = useHydratedClient();
  return (
    <div
      role="group"
      aria-label={t("review.verdict.reportMode")}
      className="flex w-fit rounded-[var(--radius)] border border-[var(--color-border)] p-px md:gap-6 md:rounded-none md:border-0 md:p-0"
    >
      {SEGMENTS.map((segment) => (
        <Button
          key={segment.value}
          type="button"
          variant="bare"
          disabled={!hydrated}
          aria-pressed={value === segment.value}
          onClick={() => {
            onChange(segment.value);
          }}
          className={MODE_CLASS}
        >
          {t(`review.verdict.${segment.labelKey}`)}
        </Button>
      ))}
    </div>
  );
}
