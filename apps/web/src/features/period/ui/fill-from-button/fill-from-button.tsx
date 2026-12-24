"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import { TooltipProvider } from "@weeklyreport/ui/components/ui/sheet/tooltip";
import { ChevronDown } from "lucide-react";
import { type JSX, type RefObject, useId, useRef } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { MENU_LINE_CLASS } from "../../../../shared/ui/report-shell/menu-line";
import { ReasonTooltip } from "../../../../shared/ui/report-shell/reason-tooltip";
import type { ReportPeriod } from "../../../report-sections";
import { sortMostRecentFirst } from "../decision-edit-dialog-model/fill-from-button-helpers";
import { useFillFromDropdown } from "../settings-periods-fields-base/use-fill-from-dropdown";
import {
  FillFromConfirmDialog,
  type FillFromHandler,
  useFillFromConfirmation,
} from "./fill-from-confirmation";
import { FillFromDropdownPanel } from "./fill-from-dropdown-panel";

// One split button: a wide main segment (fill from the most recent submitted
// period) joined to a narrow chevron segment (open the past-report picker).
// Distinct buttons keep the accessible split-button pattern.
const SPLIT_BUTTON_CONTAINER_CLASS =
  "inline-flex h-[var(--toolbar-control-h)] shrink-0 items-center overflow-hidden rounded-full border border-[var(--color-border)] bg-[color-mix(in_srgb,var(--color-card)_70%,transparent)] text-[var(--color-foreground)]";
const SPLIT_BUTTON_SEGMENT_CLASS =
  "btn-press inline-flex h-full max-md:min-h-[var(--touch-target-min)] items-center justify-center transition-colors hover:bg-[var(--color-surface-hover)] focus-visible:relative focus-visible:z-10";
// The container border consumes 2px from `h-full`; below `md`, each
// actionable segment therefore floors its own box at the touch target.
const SPLIT_BUTTON_MAIN_CLASS = `${SPLIT_BUTTON_SEGMENT_CLASS} px-2.5 max-md:min-w-[var(--touch-target-min)]`;
const SPLIT_BUTTON_CHEVRON_CLASS = `${SPLIT_BUTTON_SEGMENT_CLASS} border-l border-[var(--color-border)] px-1.5 max-md:min-w-[var(--touch-target-min)]`;

const FILL_LATEST_KEY = "fillFrom.title";
const FILL_CHOOSE_KEY = "fillFrom.choose";

interface FillFromButtonProps {
  readonly periods: ReportPeriod[];
  // Uses section ids so the parent can wire fillFrom's target/source contract.
  readonly onFillFrom?: FillFromHandler | undefined;
  readonly disabled?: boolean | undefined;
  // Published-lineage records block both segments; the server guard remains
  // the enforcement point and this string is surfaced as the visible reason.
  readonly lockedReason?: string | undefined;
  // Archived periods exist but are filtered out of `periods`; the empty-state
  // hint then points at the archive toggle.
  readonly archivedHidden?: boolean | undefined;
  // Two lines of text for a menu instead of the split icon button.
  readonly asMenuLines?: boolean | undefined;
}

function CopyIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-3.5 w-3.5"
      stroke="currentColor"
      fill="none"
      strokeWidth={2}
      aria-hidden="true"
    >
      <rect x="9" y="9" width="13" height="13" rx="2" />
      <path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1" />
    </svg>
  );
}

interface FillFromControlsProps {
  readonly wrapRef: RefObject<HTMLDivElement | null>;
  readonly copyReason: string | undefined;
  readonly chevronReason: string | undefined;
  readonly pending: boolean;
  readonly copyRef: RefObject<HTMLButtonElement | null>;
  readonly chevronRef: RefObject<HTMLButtonElement | null>;
  readonly dropdownId: string;
  readonly dropdownOpen: boolean;
  readonly onCopy: () => void;
  readonly onToggleDropdown: () => void;
}

// Both actions as lines of a menu, in words; the row itself is the button.
function MenuLines({
  wrapRef,
  copyReason,
  chevronReason,
  pending,
  copyRef,
  chevronRef,
  dropdownId,
  dropdownOpen,
  onCopy,
  onToggleDropdown,
}: FillFromControlsProps) {
  const t = useTranslations("leadPeriod");
  return (
    <div className="grid min-w-0" ref={wrapRef}>
      <TooltipProvider>
        <ReasonTooltip reason={copyReason}>
          <Button
            ref={copyRef}
            type="button"
            variant="bare"
            onClick={copyReason ? undefined : onCopy}
            disabled={pending}
            aria-disabled={copyReason ? true : undefined}
            className={MENU_LINE_CLASS}
          >
            {t(FILL_LATEST_KEY)}
          </Button>
        </ReasonTooltip>
        <ReasonTooltip reason={chevronReason}>
          <Button
            ref={chevronRef}
            type="button"
            variant="bare"
            aria-controls={dropdownOpen ? dropdownId : undefined}
            aria-expanded={dropdownOpen}
            onClick={chevronReason ? undefined : onToggleDropdown}
            disabled={pending}
            aria-disabled={chevronReason ? true : undefined}
            className={MENU_LINE_CLASS}
          >
            {t(FILL_CHOOSE_KEY)}
          </Button>
        </ReasonTooltip>
      </TooltipProvider>
    </div>
  );
}

function SplitButton({
  wrapRef,
  copyReason,
  chevronReason,
  pending,
  copyRef,
  chevronRef,
  dropdownId,
  dropdownOpen,
  onCopy,
  onToggleDropdown,
}: FillFromControlsProps) {
  const t = useTranslations("leadPeriod");
  return (
    <div className="relative inline-flex items-center" ref={wrapRef}>
      <TooltipProvider>
        <div className={SPLIT_BUTTON_CONTAINER_CLASS}>
          <ReasonTooltip reason={copyReason}>
            <Button
              ref={copyRef}
              type="button"
              variant="bare"
              aria-label={t(FILL_LATEST_KEY)}
              title={copyReason ? "" : t(FILL_LATEST_KEY)}
              onClick={copyReason ? undefined : onCopy}
              disabled={pending}
              aria-disabled={copyReason ? true : undefined}
              className={SPLIT_BUTTON_MAIN_CLASS}
            >
              <CopyIcon />
            </Button>
          </ReasonTooltip>

          <ReasonTooltip reason={chevronReason}>
            <Button
              ref={chevronRef}
              type="button"
              variant="bare"
              aria-label={t(FILL_CHOOSE_KEY)}
              aria-controls={dropdownOpen ? dropdownId : undefined}
              aria-expanded={dropdownOpen}
              title={chevronReason ? "" : t(FILL_CHOOSE_KEY)}
              onClick={chevronReason ? undefined : onToggleDropdown}
              disabled={pending}
              aria-disabled={chevronReason ? true : undefined}
              className={SPLIT_BUTTON_CHEVRON_CLASS}
            >
              <ChevronDown className="h-3 w-3" aria-hidden="true" />
            </Button>
          </ReasonTooltip>
        </div>
      </TooltipProvider>
    </div>
  );
}

// `dateRange` is produced by `formatPeriodRangeWithYear`; sorting its start
// defensively keeps the primary action correct if a caller loses the mapper's
// newest-first ordering. Unknown display formats retain input order.
const submittedPastPeriods = (periods: readonly ReportPeriod[]) =>
  sortMostRecentFirst(periods.filter((p) => !p.isCurrent && p.isSubmitted));

const filterBySearch = (periods: readonly ReportPeriod[], search: string) => {
  const query = search.toLowerCase();
  return periods.filter(
    (p) => p.weekLabel.toLowerCase().includes(query) || p.dateRange.toLowerCase().includes(query),
  );
};

export function FillFromButton({
  periods,
  onFillFrom,
  disabled = false,
  lockedReason,
  archivedHidden = false,
  asMenuLines = false,
}: FillFromButtonProps): JSX.Element {
  const t = useTranslations("leadPeriod");
  const dropdown = useFillFromDropdown();
  const dropdownId = useId();
  const fill = useFillFromConfirmation(onFillFrom);
  const copyRef = useRef<HTMLButtonElement>(null);
  const pastPeriods = submittedPastPeriods(periods);
  const previousPeriod = pastPeriods.at(0);
  const Controls = asMenuLines ? MenuLines : SplitButton;

  const requestConfirmation = (
    period: ReportPeriod | undefined,
    returnFocusRef: RefObject<HTMLButtonElement | null>,
  ) => {
    if (!period) return;
    returnFocusRef.current?.focus();
    fill.request(period);
  };

  const handleSelect = (period: ReportPeriod) => {
    dropdown.close();
    requestConfirmation(period, dropdown.triggerRef);
  };

  return (
    <>
      <Controls
        wrapRef={dropdown.wrapRef}
        copyReason={lockedReason ?? (previousPeriod ? undefined : t("fillFrom.noPast"))}
        chevronReason={lockedReason}
        pending={disabled}
        copyRef={copyRef}
        chevronRef={dropdown.triggerRef}
        dropdownId={dropdownId}
        dropdownOpen={dropdown.open}
        onCopy={() => requestConfirmation(previousPeriod, copyRef)}
        onToggleDropdown={dropdown.toggle}
      />

      <FillFromDropdownPanel
        open={dropdown.open}
        id={dropdownId}
        pos={dropdown.pos}
        panelRef={dropdown.panelRef}
        pastPeriods={pastPeriods}
        archivedHidden={archivedHidden}
        filteredPeriods={filterBySearch(pastPeriods, dropdown.search)}
        previousPeriodId={previousPeriod?.id}
        search={dropdown.search}
        onSearchChange={dropdown.setSearch}
        onSelect={handleSelect}
      />

      <FillFromConfirmDialog
        period={fill.period}
        open={fill.open}
        pending={fill.pending}
        error={fill.error}
        onConfirm={fill.confirm}
        onClose={fill.cancel}
      />
    </>
  );
}
