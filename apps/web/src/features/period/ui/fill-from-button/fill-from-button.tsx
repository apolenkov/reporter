"use client";

import { type JSX, type RefObject, useId, useRef } from "react";

import { useTranslations } from "../../../../i18n/provider";
import type { ReportPeriod } from "../../../report-sections";
import { sortMostRecentFirst } from "../decision-edit-dialog-model/fill-from-button-helpers";
import { MenuLines, SplitButton } from "../settings-periods-fields-base/fill-from-controls";
import { useFillFromDropdown } from "../settings-periods-fields-base/use-fill-from-dropdown";
import {
  FillFromConfirmDialog,
  type FillFromHandler,
  useFillFromConfirmation,
} from "./fill-from-confirmation";
import { FillFromDropdownPanel } from "./fill-from-dropdown-panel";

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

type FillFromConfirmation = ReturnType<typeof useFillFromConfirmation>;

// Focus moves to the control the confirmation hands it back to.
function requestConfirmation(
  fill: FillFromConfirmation,
  period: ReportPeriod | undefined,
  returnFocusRef: RefObject<HTMLButtonElement | null>,
): void {
  if (!period) return;
  returnFocusRef.current?.focus();
  fill.request(period);
}

// The dropdown, the pending confirmation and the focus targets of both actions.
function useFillFromFlow(periods: ReportPeriod[], onFillFrom: FillFromHandler | undefined) {
  const dropdown = useFillFromDropdown();
  const dropdownId = useId();
  const fill = useFillFromConfirmation(onFillFrom);
  const copyRef = useRef<HTMLButtonElement>(null);
  const pastPeriods = submittedPastPeriods(periods);
  const previousPeriod = pastPeriods.at(0);
  const handleSelect = (period: ReportPeriod) => {
    dropdown.close();
    requestConfirmation(fill, period, dropdown.triggerRef);
  };
  const copyLatest = () => {
    requestConfirmation(fill, previousPeriod, copyRef);
  };

  return {
    dropdown,
    dropdownId,
    fill,
    copyRef,
    pastPeriods,
    previousPeriod,
    handleSelect,
    copyLatest,
  };
}

interface FillFromOverlaysProps {
  readonly flow: ReturnType<typeof useFillFromFlow>;
  readonly archivedHidden: boolean;
}

// The past-report picker and the confirmation both actions lead to.
function FillFromOverlays({ flow, archivedHidden }: FillFromOverlaysProps): JSX.Element {
  const { dropdown, dropdownId, fill, pastPeriods, previousPeriod, handleSelect } = flow;
  const { panelRef } = dropdown;
  return (
    <>
      <FillFromDropdownPanel
        open={dropdown.open}
        id={dropdownId}
        pos={dropdown.pos}
        panelRef={panelRef}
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

export function FillFromButton(props: FillFromButtonProps): JSX.Element {
  const { periods, onFillFrom, disabled = false, lockedReason } = props;
  const { archivedHidden = false, asMenuLines = false } = props;
  const t = useTranslations("leadPeriod");
  const flow = useFillFromFlow(periods, onFillFrom);
  const { dropdown, copyRef } = flow;
  const { wrapRef, triggerRef } = dropdown;
  const Controls = asMenuLines ? MenuLines : SplitButton;

  return (
    <>
      <Controls
        wrapRef={wrapRef}
        copyReason={lockedReason ?? (flow.previousPeriod ? undefined : t("fillFrom.noPast"))}
        chevronReason={lockedReason}
        pending={disabled}
        copyRef={copyRef}
        chevronRef={triggerRef}
        dropdownId={flow.dropdownId}
        dropdownOpen={dropdown.open}
        onCopy={flow.copyLatest}
        onToggleDropdown={dropdown.toggle}
      />

      <FillFromOverlays flow={flow} archivedHidden={archivedHidden} />
    </>
  );
}
