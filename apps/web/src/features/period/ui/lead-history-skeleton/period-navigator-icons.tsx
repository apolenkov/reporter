"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import { type JSX, useId } from "react";
import { toast } from "sonner";

import { type AppTranslator, useAppLocale, useTranslations } from "../../../../i18n/provider";
import { formatDateWithYear } from "../../../../shared/lib/format/format-date";
import type { ReportPeriod } from "../../../report-sections";
import type { PeriodNavigatorSelection } from "../../model/use-lead-form-fill-from/use-period-navigator";

function ChevronLeft(): JSX.Element {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-3.5 w-3.5"
      stroke="currentColor"
      fill="none"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M15 18l-6-6 6-6" />
    </svg>
  );
}

function ChevronRight(): JSX.Element {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-3.5 w-3.5"
      stroke="currentColor"
      fill="none"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M9 18l6-6-6-6" />
    </svg>
  );
}

export function ChevronDown(): JSX.Element {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-3.5 w-3.5"
      stroke="currentColor"
      fill="none"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M6 9l6 6 6-6" />
    </svg>
  );
}

const ARROW_GRID_CLASS = {
  prev: "max-md:min-w-[var(--touch-target-min)] col-start-1 row-start-2 md:col-auto md:row-auto",
  next: "max-md:min-w-[var(--touch-target-min)] col-start-2 row-start-2 md:col-auto md:row-auto",
} as const;

interface PeriodNavArrowButtonProps {
  readonly compact?: boolean | undefined; // icon only, a full touch target
  readonly unavailableReason?: string | undefined;
  readonly direction: "prev" | "next";
  readonly onClick: () => void;
  readonly disabled: boolean;
  readonly title: string;
}

function arrowLook(direction: "prev" | "next", compact: boolean) {
  if (compact)
    return {
      variant: "ghost",
      size: "icon-touch",
      className:
        "disabled:bg-transparent disabled:text-muted-foreground aria-disabled:bg-transparent aria-disabled:text-muted-foreground aria-disabled:hover:bg-transparent aria-disabled:hover:text-muted-foreground",
    } as const;
  return { variant: "outline", size: "sm", className: ARROW_GRID_CLASS[direction] } as const;
}

// An unavailable arrow stays pressable and answers with its reason.
function arrowAvailability(reason: string | undefined, reasonId: string) {
  if (!reason) return {};
  return {
    onUnavailable: () => {
      toast.info(reason);
    },
    "aria-disabled": true,
    "aria-describedby": reasonId,
  };
}

interface ArrowContentProps {
  readonly isPrev: boolean;
  readonly compact: boolean;
  readonly reason: string | undefined;
  readonly reasonId: string;
}

function ArrowContent({ isPrev, compact, reason, reasonId }: ArrowContentProps): JSX.Element {
  const t = useTranslations("leadPeriod");
  return (
    <>
      {reason && (
        <span className="sr-only" id={reasonId}>
          {reason}
        </span>
      )}
      {isPrev && <ChevronLeft />}
      {!compact && (
        <span className="hidden text-compact font-medium md:inline">
          {isPrev ? t("nav.previous") : t("nav.next")}
        </span>
      )}
      {!isPrev && <ChevronRight />}
    </>
  );
}

function PeriodNavArrowButton(props: PeriodNavArrowButtonProps): JSX.Element {
  const { direction, unavailableReason: reason, onClick, disabled, title } = props;
  const { compact = false } = props;
  const t = useTranslations("leadPeriod");
  const reasonId = useId();
  const isPrev = direction === "prev";
  return (
    <Button
      type="button"
      {...arrowLook(direction, compact)}
      onClick={onClick}
      {...arrowAvailability(reason, reasonId)}
      disabled={disabled && !reason}
      title={reason ?? title}
      aria-label={isPrev ? t("nav.previousPeriod") : t("nav.nextPeriod")}
    >
      <ArrowContent isPrev={isPrev} compact={compact} reason={reason} reasonId={reasonId} />
    </Button>
  );
}

interface PeriodArrowProps {
  readonly selection: PeriodNavigatorSelection;
  readonly compact: boolean;
}

export function PeriodPrevButton({ selection, compact }: PeriodArrowProps): JSX.Element {
  const t = useTranslations("leadPeriod");
  return (
    <PeriodNavArrowButton
      direction="prev"
      compact={compact}
      onClick={selection.goPrev}
      disabled={!selection.hasPrev}
      title={t("nav.previousPeriod")}
    />
  );
}

const DAYS_PER_WEEK = 7;
function latestWeekReason(
  period: ReportPeriod | undefined,
  t: AppTranslator<"leadPeriod">,
  locale: "en" | "ru",
): string | undefined {
  if (!period?.periodStart) return undefined;
  const next = new Date(period.periodStart);
  next.setUTCDate(next.getUTCDate() + DAYS_PER_WEEK);
  return t("nav.latestWeekReason", { date: formatDateWithYear(next, locale) });
}

interface PeriodNextButtonProps extends PeriodArrowProps {
  readonly explainLatest: boolean;
}

export function PeriodNextButton({
  selection,
  explainLatest,
  compact,
}: PeriodNextButtonProps): JSX.Element {
  const t = useTranslations("leadPeriod");
  const locale = useAppLocale();
  return (
    <PeriodNavArrowButton
      direction="next"
      compact={compact}
      unavailableReason={
        explainLatest && !selection.hasNext
          ? latestWeekReason(selection.selectedPeriod, t, locale)
          : undefined
      }
      onClick={selection.goNext}
      disabled={!selection.hasNext}
      title={selection.hasNext ? t("nav.nextPeriod") : t("nav.latestPeriod")}
    />
  );
}
