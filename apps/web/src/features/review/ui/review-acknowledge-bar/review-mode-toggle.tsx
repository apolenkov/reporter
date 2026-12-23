"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import {
  segmentClassName,
  SegmentedToggle,
} from "../../../../shared/ui/report-shell/segmented-toggle/segmented-toggle";

// "review" surfaces comment composers and section verdicts; offered only when
// the caller can review at least one section.
export type ReviewMode = "read" | "review";

const SEGMENTS: readonly { value: ReviewMode; labelKey: "modeRead" | "modeReview" }[] = [
  { value: "read", labelKey: "modeRead" },
  { value: "review", labelKey: "modeReview" },
];

export function ReviewModeToggle({
  value,
  onChange,
}: {
  readonly value: ReviewMode;
  readonly onChange: (next: ReviewMode) => void;
}): JSX.Element {
  const t = useTranslations("leadRecords");
  return (
    <SegmentedToggle ariaLabel={t("review.verdict.reportMode")}>
      {SEGMENTS.map((segment) => (
        <Button
          key={segment.value}
          type="button"
          variant="bare"
          aria-pressed={value === segment.value}
          onClick={() => onChange(segment.value)}
          className={segmentClassName(value === segment.value)}
        >
          {t(`review.verdict.${segment.labelKey}`)}
        </Button>
      ))}
    </SegmentedToggle>
  );
}
