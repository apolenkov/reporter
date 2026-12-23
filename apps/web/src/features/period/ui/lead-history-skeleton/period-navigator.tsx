"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import { type JSX, type ReactNode, useId } from "react";
import { toast } from "sonner";

import { type AppTranslator, useAppLocale, useTranslations } from "../../../../i18n/provider";
import { formatDateWithYear } from "../../../../shared/lib/format/format-date";
import type { ReportPeriod } from "../../../report-sections";
import type {
  PeriodListboxNav,
  PeriodNavigatorSelection,
} from "../../model/use-lead-form-fill-from/use-period-navigator";
import {
  periodLabel,
  usePeriodNavigator,
} from "../../model/use-lead-form-fill-from/use-period-navigator";
import { ArchivedBadge, PeriodListboxPanel } from "./period-listbox-panel";
import { ChevronDown, ChevronLeft, ChevronRight } from "./period-navigator-icons";

interface PeriodNavigatorProps {
  readonly explainLatest?: boolean;
  readonly periods: readonly ReportPeriod[];
  // Explicit addressed id takes precedence over pathname inference.
  readonly currentPeriodId?: string | undefined;
  // Allows other roles to supply an addressed-path scheme instead of the
  // lead-specific default URL.
  readonly urlBuilder?: ((periodId: string) => string) | undefined;
  // Only the lead surface opts into submitted markers.
  readonly showLeadSubmissionMarkers?: boolean | undefined;
  // Source this marker only from the lead's own section, never a head-shell
  // fabricated flag.
  readonly leadSubmittedAt?: Date | string | null | undefined;
  readonly fallbackLabel?: string | undefined;
  // Archive toggle and optional notice rendered beside the arrows on the
  // second phone row and after the arrows on desktop.
  readonly trailingControls?: ReactNode;
}

function PeriodNavArrowButton({
  direction,
  unavailableReason,
  onClick,
  disabled,
  title,
}: {
  readonly unavailableReason?: string | undefined;
  readonly direction: "prev" | "next";
  readonly onClick: () => void;
  readonly disabled: boolean;
  readonly title: string;
}) {
  const t = useTranslations("leadPeriod");
  const reasonId = useId();
  const isPrev = direction === "prev";
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      className={`max-md:min-w-[var(--touch-target-min)] ${
        isPrev
          ? "col-start-1 row-start-2 md:col-auto md:row-auto"
          : "col-start-2 row-start-2 md:col-auto md:row-auto"
      }`}
      onClick={onClick}
      {...(unavailableReason
        ? {
            onUnavailable: () => {
              toast.info(unavailableReason);
            },
          }
        : {})}
      disabled={disabled && !unavailableReason}
      aria-disabled={unavailableReason ? true : undefined}
      aria-describedby={unavailableReason ? reasonId : undefined}
      title={unavailableReason ?? title}
      aria-label={isPrev ? t("nav.previousPeriod") : t("nav.nextPeriod")}
    >
      {unavailableReason && (
        <span className="sr-only" id={reasonId}>
          {unavailableReason}
        </span>
      )}
      {isPrev && <ChevronLeft />}
      <span className="hidden text-compact font-medium md:inline">
        {isPrev ? t("nav.previous") : t("nav.next")}
      </span>
      {!isPrev && <ChevronRight />}
    </Button>
  );
}

function PeriodSelectTrigger({
  listbox,
  selectedPeriod,
  fallbackLabel,
}: {
  readonly listbox: PeriodListboxNav;
  readonly selectedPeriod: ReportPeriod | undefined;
  readonly fallbackLabel?: string | undefined;
}) {
  const {
    open,
    activeIdx,
    hasOptions,
    optionIdPrefix,
    triggerRef,
    listboxId,
    toggleOpen,
    handleTriggerKeyDown,
  } = listbox;
  const t = useTranslations("leadPeriod");
  const locale = useAppLocale();
  const label = selectedPeriod ? periodLabel(selectedPeriod, locale) : (fallbackLabel ?? "");
  const shortLabel = selectedPeriod
    ? periodLabel(
        {
          ...selectedPeriod,
          dateRange: selectedPeriod.shortDateRange ?? selectedPeriod.dateRange,
        },
        locale,
      )
    : label;
  return (
    <div className="relative col-span-full row-start-1 min-w-0 flex-1 md:col-auto md:row-auto md:w-[24ch] md:flex-none">
      <Button
        ref={triggerRef}
        type="button"
        variant="bare"
        role="combobox"
        aria-label={label ? t("nav.periodTriggerAria", { label }) : t("nav.selectReportingPeriod")}
        title={label || undefined}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-activedescendant={open && hasOptions ? `${optionIdPrefix}${activeIdx}` : undefined}
        className="flex h-[var(--toolbar-control-h)] w-full cursor-pointer items-center gap-1.5 truncate rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-card)] px-2 pr-7 text-left text-compact font-semibold text-[var(--color-foreground)] max-md:min-h-[var(--touch-target-min)] max-md:min-w-[var(--touch-target-min)] focus:border-[var(--color-brand-accent)]"
        onClick={toggleOpen}
        onKeyDown={handleTriggerKeyDown}
      >
        <span className="truncate md:hidden">{shortLabel}</span>
        <span className="hidden truncate md:inline">{label}</span>
        {/* R30: no in-trigger Submitted badge — the header already announces
            the same displayed-period status; the marker stays in the listbox. */}
        {selectedPeriod?.archived && <ArchivedBadge />}
      </Button>
      <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--color-muted-foreground)]">
        <ChevronDown />
      </span>
    </div>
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

export function PeriodNavigator({
  explainLatest = false,
  periods,
  currentPeriodId,
  urlBuilder,
  showLeadSubmissionMarkers = false,
  leadSubmittedAt = null,
  fallbackLabel,
  trailingControls,
}: PeriodNavigatorProps): JSX.Element {
  const t = useTranslations("leadPeriod");
  const locale = useAppLocale();
  // Per-lead marker is only known for the displayed period (one submittedAt,
  // not whole history). Shows when the lead surface opted in and is submitted.
  const selectedSubmitted = showLeadSubmissionMarkers && leadSubmittedAt != null;
  const { selection, listbox } = usePeriodNavigator({
    periods,
    currentPeriodId,
    urlBuilder,
    selectedSubmitted,
  });

  return (
    <div
      className="grid min-w-0 max-w-full shrink-0 basis-full grid-cols-[auto_auto_minmax(0,1fr)] items-center gap-1.5 md:flex md:basis-auto"
      onTouchStart={listbox.handleTouchStart}
      onTouchEnd={listbox.handleTouchEnd}
      role="group"
      aria-label={t("nav.navigationGroup")}
    >
      <PeriodNavArrowButton
        direction="prev"
        onClick={selection.goPrev}
        disabled={!selection.hasPrev}
        title={t("nav.previousPeriod")}
      />

      <PeriodSelectTrigger
        listbox={listbox}
        selectedPeriod={selection.selectedPeriod}
        fallbackLabel={fallbackLabel}
      />

      <PeriodNavArrowButton
        direction="next"
        unavailableReason={
          explainLatest && !selection.hasNext
            ? latestWeekReason(selection.selectedPeriod, t, locale)
            : undefined
        }
        onClick={selection.goNext}
        disabled={!selection.hasNext}
        title={selection.hasNext ? t("nav.nextPeriod") : t("nav.latestPeriod")}
      />

      {trailingControls ? (
        <div className="col-start-3 row-start-2 flex min-w-0 items-center gap-1.5 md:col-auto md:row-auto md:shrink-0">
          {trailingControls}
        </div>
      ) : null}

      <PeriodOptionsPanel listbox={listbox} selection={selection} />
    </div>
  );
}

// Portaled listbox panel; rendered only while open and after the trigger rect
// has been measured.
function PeriodOptionsPanel({
  listbox,
  selection,
}: {
  readonly listbox: PeriodListboxNav;
  readonly selection: PeriodNavigatorSelection;
}) {
  if (!listbox.open || !listbox.panelPos) {
    return null;
  }
  return (
    <PeriodListboxPanel
      options={selection.options}
      selectedId={selection.selectedPeriod?.id}
      activeIdx={listbox.activeIdx}
      pos={listbox.panelPos}
      panelRef={listbox.panelRef}
      listboxId={listbox.listboxId}
      optionIdPrefix={listbox.optionIdPrefix}
      onHover={listbox.setActiveIdx}
      onSelect={listbox.selectOption}
      onKeyDown={listbox.handleListKeyDown}
    />
  );
}
