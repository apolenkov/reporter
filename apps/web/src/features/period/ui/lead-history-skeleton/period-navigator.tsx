"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import type { JSX, ReactNode } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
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
import { ChevronDown, PeriodNextButton, PeriodPrevButton } from "./period-navigator-icons";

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
  // A page may place the arrows and the week list apart; "all" keeps both.
  readonly parts?: "all" | "arrows" | "picker" | undefined;
}

const NAVIGATOR_CLASS = {
  all: "grid min-w-0 max-w-full shrink-0 basis-full grid-cols-[auto_auto_minmax(0,1fr)] items-center gap-2 md:flex md:basis-auto",
  arrows: "flex shrink-0 items-center gap-2",
  picker: "flex min-w-0 max-w-full flex-wrap items-center gap-2",
} as const;

const TRIGGER_CLASS =
  "flex h-[var(--toolbar-control-h)] w-full cursor-pointer items-center gap-1.5 truncate rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-card)] px-2 pr-7 text-left text-compact font-semibold text-[var(--color-foreground)] max-md:min-h-[var(--touch-target-min)] max-md:min-w-[var(--touch-target-min)] focus:border-[var(--color-brand-accent)]";

function useTriggerLabels(
  selectedPeriod: ReportPeriod | undefined,
  fallbackLabel: string | undefined,
): { readonly label: string; readonly shortLabel: string } {
  const locale = useAppLocale();
  const label = selectedPeriod ? periodLabel(selectedPeriod, locale) : (fallbackLabel ?? "");
  if (!selectedPeriod) return { label, shortLabel: label };
  const dateRange = selectedPeriod.shortDateRange ?? selectedPeriod.dateRange;
  return { label, shortLabel: periodLabel({ ...selectedPeriod, dateRange }, locale) };
}

// The option the open combobox points at.
function activeOptionId(open: boolean, hasOptions: boolean, optionId: string): string | undefined {
  return open && hasOptions ? optionId : undefined;
}

interface TriggerValueProps {
  readonly label: string;
  readonly shortLabel: string;
  readonly archived: boolean | undefined;
}

function TriggerValue({ label, shortLabel, archived }: TriggerValueProps) {
  return (
    <>
      <span className="truncate md:hidden">{shortLabel}</span>
      <span className="hidden truncate md:inline">{label}</span>
      {/* R30: no in-trigger Submitted badge — the header already announces
          the same displayed-period status; the marker stays in the listbox. */}
      {archived && <ArchivedBadge />}
    </>
  );
}

function TriggerChevron(): JSX.Element {
  return (
    <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--color-muted-foreground)]">
      <ChevronDown />
    </span>
  );
}

interface PeriodSelectTriggerProps {
  readonly listbox: PeriodListboxNav;
  readonly selectedPeriod: ReportPeriod | undefined;
  readonly fallbackLabel?: string | undefined;
}

function PeriodSelectTrigger(props: PeriodSelectTriggerProps) {
  const { listbox, selectedPeriod, fallbackLabel } = props;
  const { open, activeIdx, hasOptions, optionIdPrefix, triggerRef } = listbox;
  const { listboxId, toggleOpen, handleTriggerKeyDown } = listbox;
  const t = useTranslations("leadPeriod");
  const { label, shortLabel } = useTriggerLabels(selectedPeriod, fallbackLabel);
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
        aria-activedescendant={activeOptionId(open, hasOptions, `${optionIdPrefix}${activeIdx}`)}
        className={TRIGGER_CLASS}
        onClick={toggleOpen}
        onKeyDown={handleTriggerKeyDown}
      >
        <TriggerValue label={label} shortLabel={shortLabel} archived={selectedPeriod?.archived} />
      </Button>
      <TriggerChevron />
    </div>
  );
}

function useDisplayedPeriod(props: PeriodNavigatorProps) {
  const { periods, currentPeriodId, urlBuilder } = props;
  const { showLeadSubmissionMarkers = false, leadSubmittedAt = null } = props;
  // Per-lead marker is only known for the displayed period (one submittedAt,
  // not whole history). Shows when the lead surface opted in and is submitted.
  const selectedSubmitted = showLeadSubmissionMarkers && leadSubmittedAt != null;
  return usePeriodNavigator({ periods, currentPeriodId, urlBuilder, selectedSubmitted });
}

function TrailingControls({ children }: { readonly children: ReactNode }) {
  if (!children) return null;
  return (
    <div className="col-start-3 row-start-2 flex min-w-0 items-center gap-2 md:col-auto md:row-auto md:shrink-0">
      {children}
    </div>
  );
}

interface NavigatorControlsProps {
  readonly view: ReturnType<typeof usePeriodNavigator>;
  readonly parts: NonNullable<PeriodNavigatorProps["parts"]>;
  readonly explainLatest: boolean;
  readonly fallbackLabel: string | undefined;
}

function NavigatorControls({ view, parts, explainLatest, fallbackLabel }: NavigatorControlsProps) {
  const { selection, listbox } = view;
  const arrows = parts !== "picker";
  const compact = parts === "arrows";
  return (
    <>
      {arrows && <PeriodPrevButton selection={selection} compact={compact} />}

      {parts !== "arrows" && (
        <PeriodSelectTrigger
          listbox={listbox}
          selectedPeriod={selection.selectedPeriod}
          fallbackLabel={fallbackLabel}
        />
      )}

      {arrows && (
        <PeriodNextButton selection={selection} explainLatest={explainLatest} compact={compact} />
      )}
    </>
  );
}

export function PeriodNavigator(props: PeriodNavigatorProps): JSX.Element {
  const { explainLatest = false, fallbackLabel, parts = "all" } = props;
  const t = useTranslations("leadPeriod");
  const view = useDisplayedPeriod(props);
  // The portaled listbox bubbles touches through the picker, not the arrows.
  const listenForSwipe = parts !== "picker" || view.listbox.open;
  const { handleTouchStart, handleTouchEnd } = view.listbox;

  return (
    <div
      className={NAVIGATOR_CLASS[parts]}
      onTouchStart={listenForSwipe ? handleTouchStart : undefined}
      onTouchEnd={listenForSwipe ? handleTouchEnd : undefined}
      role="group"
      aria-label={t("nav.navigationGroup")}
    >
      <NavigatorControls
        view={view}
        parts={parts}
        explainLatest={explainLatest}
        fallbackLabel={fallbackLabel}
      />

      <TrailingControls>{props.trailingControls}</TrailingControls>

      <PeriodOptionsPanel listbox={view.listbox} selection={view.selection} />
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
