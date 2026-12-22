"use client";

import type { PeriodState } from "@weeklyreport/shared";
import { type JSX, type KeyboardEvent as ReactKeyboardEvent } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { DocumentBodyPortal } from "../../../../shared/ui/dialogs/document-body-portal";
import type { AnchoredPanelCoordinates } from "../../model/use-anchored-panel-position";
import { periodLabel } from "../../model/use-lead-form-fill-from/use-period-navigator";

// Portals to document.body so the toolbar's overflow clip cannot truncate it
// (position:fixed from the trigger rect; scroll/resize tracked — same pattern
// as FillFromButton).

interface PeriodOption {
  readonly id: string;
  readonly dateRange: string;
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
    <span className="inline-flex items-center rounded-[var(--radius-pill)] bg-[var(--color-muted)] px-1.5 py-0.5 text-xs font-semibold text-[var(--color-muted-foreground)]">
      {t("nav.archived")}
    </span>
  );
}

// Neutral submitted marker comes only from the current lead's submittedAt;
// head/viewer navigators omit it.
function SubmittedBadge() {
  const t = useTranslations("leadPeriod");
  return (
    <span className="inline-flex items-center rounded-[var(--radius-pill)] bg-[var(--color-success)] px-1.5 py-0.5 text-xs font-semibold text-[var(--color-primary)]">
      {t("nav.submitted")}
    </span>
  );
}

function PeriodOptionRow({
  option,
  optionId,
  isSelected,
  isActive,
  onHover,
  onSelect,
  onKeyDown,
}: {
  readonly option: PeriodOption;
  readonly optionId: string;
  readonly isSelected: boolean;
  readonly isActive: boolean;
  readonly onHover: () => void;
  readonly onSelect: () => void;
  readonly onKeyDown: (e: ReactKeyboardEvent<HTMLDivElement>) => void;
}) {
  const locale = useAppLocale();
  return (
    <div
      id={optionId}
      role="option"
      tabIndex={-1}
      aria-selected={isSelected}
      className={[
        "flex max-md:min-h-[var(--touch-target-min)] cursor-pointer items-center gap-2 px-3 py-2 text-compact",
        isSelected
          ? "font-semibold text-[var(--color-brand-accent)]"
          : "text-[var(--color-foreground)]",
        isActive ? "bg-[var(--color-surface-hover)]" : "",
      ].join(" ")}
      onMouseEnter={onHover}
      onClick={onSelect}
      onKeyDown={(e) => {
        e.stopPropagation();
        onKeyDown(e);
      }}
      onMouseDown={(e) => {
        // Keep focus on the trigger; prevent the panel from stealing it.
        if (e.button === 0) e.preventDefault();
      }}
    >
      <span className="flex-1 truncate">{periodLabel(option, locale)}</span>
      {option.submitted && <SubmittedBadge />}
      {option.archived && <ArchivedBadge />}
      {isSelected && (
        <span aria-hidden="true" className="text-xs">
          ✓
        </span>
      )}
    </div>
  );
}

export function PeriodListboxPanel({
  options,
  selectedId,
  activeIdx,
  pos,
  panelRef,
  listboxId,
  optionIdPrefix,
  onHover,
  onSelect,
  onKeyDown,
}: PeriodListboxPanelProps): JSX.Element {
  const t = useTranslations("leadPeriod");
  return (
    <DocumentBodyPortal>
      <div
        ref={panelRef}
        id={listboxId}
        role="listbox"
        aria-label={t("nav.listboxLabel")}
        tabIndex={-1}
        className="fixed z-50 overflow-y-auto rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-popover)] py-1 shadow-lg"
        style={{
          top: pos.top,
          bottom: pos.bottom,
          left: pos.left,
          minWidth: pos.width,
          // Long option labels truncate inside this bound instead of pushing
          // the panel past the right edge on narrow viewports.
          maxWidth: "calc(100vw - 32px)",
          maxHeight: pos.maxHeight,
        }}
        onKeyDown={onKeyDown}
      >
        {options.map((opt, idx) => (
          <PeriodOptionRow
            key={opt.id}
            option={opt}
            optionId={`${optionIdPrefix}${idx}`}
            isSelected={opt.id === selectedId}
            isActive={idx === activeIdx}
            onHover={() => onHover(idx)}
            onSelect={() => onSelect(opt.id)}
            onKeyDown={onKeyDown}
          />
        ))}
      </div>
    </DocumentBodyPortal>
  );
}
