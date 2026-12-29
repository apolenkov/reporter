"use client";

import type { PeriodState } from "@weeklyreport/shared";
import { Badge } from "@weeklyreport/ui/components/ui/badge";
import { cn } from "@weeklyreport/ui/lib/utils";
import { type JSX, type KeyboardEvent as ReactKeyboardEvent } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { DocumentBodyPortal } from "../../../../shared/ui/dialogs/document-body-portal";
import type { AnchoredPanelCoordinates } from "../../model/use-anchored-panel-position";
import { periodLabel } from "../../model/use-lead-form-fill-from/use-period-navigator";

// Portals to document.body so the toolbar's overflow clip cannot truncate it
// (position:fixed from the trigger rect; scroll/resize tracked — same pattern
// as FillFromButton).

export interface PeriodOption {
  readonly id: string;
  readonly dateRange: string;
  readonly shortDateRange?: string | undefined;
  readonly isCurrent: boolean;
  readonly periodState?: PeriodState | undefined;
  readonly archived: boolean;
  // Per-lead submitted marker. Only ever true for the lead surface and only on
  // the currently-selected period (the navigator has a submittedAt value for
  // the displayed period alone, never the whole history).
  readonly submitted?: boolean;
}

interface PeriodListboxPanelProps {
  readonly options: readonly PeriodOption[];
  readonly selectedId: string | undefined;
  readonly activeIdx: number;
  readonly pos: AnchoredPanelCoordinates;
  readonly panelRef: React.RefObject<HTMLDivElement | null>;
  // Per-instance scoped ids (useId) so two navigators on one page never
  // collide on the listbox / option DOM ids that aria-controls and
  // aria-activedescendant point at.
  readonly listboxId: string;
  readonly optionIdPrefix: string;
  readonly onHover: (idx: number) => void;
  readonly onSelect: (periodId: string) => void;
  readonly onKeyDown: (e: ReactKeyboardEvent<HTMLDivElement>) => void;
}

export function ArchivedBadge(): JSX.Element {
  const t = useTranslations("leadPeriod");
  return (
    <Badge tone="neutral" className="px-1.5">
      {t("nav.archived")}
    </Badge>
  );
}

// Neutral submitted marker comes only from the current lead's submittedAt;
// head/viewer navigators omit it.
function SubmittedBadge() {
  const t = useTranslations("leadPeriod");
  return (
    <Badge tone="success" className="px-1.5">
      {t("nav.submitted")}
    </Badge>
  );
}

export function PeriodOptionContent({
  option,
  isSelected,
}: {
  readonly option: PeriodOption;
  readonly isSelected: boolean;
}): JSX.Element {
  const locale = useAppLocale();
  const shortLabel = periodLabel(
    { ...option, dateRange: option.shortDateRange ?? option.dateRange },
    locale,
  );
  return (
    <>
      <span className="flex-1 truncate md:hidden" aria-hidden="true">
        {shortLabel}
      </span>
      <span className="sr-only md:not-sr-only md:flex-1 md:truncate">
        {periodLabel(option, locale)}
      </span>
      {option.submitted && <SubmittedBadge />}
      {option.archived && <ArchivedBadge />}
      {isSelected && (
        <span aria-hidden="true" className="text-xs">
          ✓
        </span>
      )}
    </>
  );
}

interface PeriodOptionRowProps {
  readonly option: PeriodOption;
  readonly optionId: string;
  readonly isSelected: boolean;
  readonly isActive: boolean;
  readonly onHover: () => void;
  readonly onSelect: () => void;
  readonly onKeyDown: (e: ReactKeyboardEvent<HTMLDivElement>) => void;
}

function PeriodOptionRow(props: PeriodOptionRowProps) {
  const { option, isSelected } = props;
  return (
    <div
      id={props.optionId}
      role="option"
      tabIndex={-1}
      aria-selected={isSelected}
      className={[
        "flex max-md:min-h-[var(--touch-target-min)] cursor-pointer items-center gap-2 px-3 py-2 text-compact",
        isSelected
          ? "font-semibold text-[var(--color-brand-accent)]"
          : "text-[var(--color-foreground)]",
        props.isActive ? "bg-[var(--color-surface-hover)]" : "",
      ].join(" ")}
      onMouseEnter={props.onHover}
      onClick={props.onSelect}
      onKeyDown={(e) => {
        e.stopPropagation();
        props.onKeyDown(e);
      }}
      onMouseDown={(e) => {
        // Keep focus on the trigger; prevent the panel from stealing it.
        if (e.button === 0) e.preventDefault();
      }}
    >
      <PeriodOptionContent option={option} isSelected={isSelected} />
    </div>
  );
}

type PeriodOptionListProps = Pick<
  PeriodListboxPanelProps,
  "options" | "selectedId" | "activeIdx" | "optionIdPrefix" | "onHover" | "onSelect" | "onKeyDown"
>;

function PeriodOptionList(props: PeriodOptionListProps) {
  const { onHover, onSelect } = props;
  return (
    <>
      {props.options.map((opt, idx) => (
        <PeriodOptionRow
          key={opt.id}
          option={opt}
          optionId={`${props.optionIdPrefix}${idx}`}
          isSelected={opt.id === props.selectedId}
          isActive={idx === props.activeIdx}
          onHover={() => {
            onHover(idx);
          }}
          onSelect={() => {
            onSelect(opt.id);
          }}
          onKeyDown={props.onKeyDown}
        />
      ))}
    </>
  );
}

function panelClassName(pos: AnchoredPanelCoordinates) {
  return cn(
    "fixed z-[var(--layer-popover)] overflow-y-auto rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-popover)] py-1 shadow-lg animate-layer-in",
    // Grows from the side that touches the trigger.
    pos.bottom === undefined ? "origin-top" : "origin-bottom",
  );
}

function panelStyle(pos: AnchoredPanelCoordinates) {
  return {
    top: pos.top,
    bottom: pos.bottom,
    left: pos.left,
    minWidth: pos.width,
    // Long option labels truncate inside this bound instead of pushing
    // the panel past the right edge on narrow viewports.
    maxWidth: "calc(100vw - 2rem)",
    maxHeight: pos.maxHeight,
  };
}

export function PeriodListboxPanel({ panelRef, ...props }: PeriodListboxPanelProps): JSX.Element {
  const { pos, onKeyDown } = props;
  const t = useTranslations("leadPeriod");
  return (
    <DocumentBodyPortal>
      <div
        ref={panelRef}
        id={props.listboxId}
        role="listbox"
        aria-label={t("nav.listboxLabel")}
        tabIndex={-1}
        className={panelClassName(pos)}
        style={panelStyle(pos)}
        onKeyDown={onKeyDown}
      >
        <PeriodOptionList
          options={props.options}
          selectedId={props.selectedId}
          activeIdx={props.activeIdx}
          optionIdPrefix={props.optionIdPrefix}
          onHover={props.onHover}
          onSelect={props.onSelect}
          onKeyDown={onKeyDown}
        />
      </div>
    </DocumentBodyPortal>
  );
}
