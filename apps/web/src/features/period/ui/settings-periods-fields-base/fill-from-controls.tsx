"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import { TooltipProvider } from "@weeklyreport/ui/components/ui/sheet/tooltip";
import { ChevronDown } from "lucide-react";
import type { JSX, RefObject } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { MENU_LINE_CLASS } from "../../../../shared/ui/report-shell/menu-line";
import { ReasonTooltip } from "../../../../shared/ui/report-shell/reason-tooltip";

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

interface CopyActionProps {
  readonly copyRef: RefObject<HTMLButtonElement | null>;
  readonly reason: string | undefined;
  readonly pending: boolean;
  readonly onCopy: () => void;
}

interface ChooseActionProps {
  readonly chevronRef: RefObject<HTMLButtonElement | null>;
  readonly reason: string | undefined;
  readonly pending: boolean;
  readonly dropdownId: string;
  readonly dropdownOpen: boolean;
  readonly onToggleDropdown: () => void;
}

function CopyMenuLine({ copyRef, reason, pending, onCopy }: CopyActionProps): JSX.Element {
  const t = useTranslations("leadPeriod");
  return (
    <ReasonTooltip reason={reason}>
      <Button
        ref={copyRef}
        type="button"
        variant="bare"
        onClick={reason ? undefined : onCopy}
        disabled={pending}
        aria-disabled={reason ? true : undefined}
        className={MENU_LINE_CLASS}
      >
        {t(FILL_LATEST_KEY)}
      </Button>
    </ReasonTooltip>
  );
}

function ChooseMenuLine(props: ChooseActionProps): JSX.Element {
  const { chevronRef, reason, pending, dropdownId, dropdownOpen, onToggleDropdown } = props;
  const t = useTranslations("leadPeriod");
  return (
    <ReasonTooltip reason={reason}>
      <Button
        ref={chevronRef}
        type="button"
        variant="bare"
        aria-controls={dropdownOpen ? dropdownId : undefined}
        aria-expanded={dropdownOpen}
        onClick={reason ? undefined : onToggleDropdown}
        disabled={pending}
        aria-disabled={reason ? true : undefined}
        className={MENU_LINE_CLASS}
      >
        {t(FILL_CHOOSE_KEY)}
      </Button>
    </ReasonTooltip>
  );
}

// Both actions as lines of a menu, in words; the row itself is the button.
export function MenuLines({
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
}: FillFromControlsProps): JSX.Element {
  return (
    <div className="grid min-w-0 gap-2" ref={wrapRef}>
      <TooltipProvider>
        <CopyMenuLine copyRef={copyRef} reason={copyReason} pending={pending} onCopy={onCopy} />
        <ChooseMenuLine
          chevronRef={chevronRef}
          reason={chevronReason}
          pending={pending}
          dropdownId={dropdownId}
          dropdownOpen={dropdownOpen}
          onToggleDropdown={onToggleDropdown}
        />
      </TooltipProvider>
    </div>
  );
}

function CopySegment({ copyRef, reason, pending, onCopy }: CopyActionProps): JSX.Element {
  const t = useTranslations("leadPeriod");
  return (
    <ReasonTooltip reason={reason}>
      <Button
        ref={copyRef}
        type="button"
        variant="bare"
        aria-label={t(FILL_LATEST_KEY)}
        title={reason ? "" : t(FILL_LATEST_KEY)}
        onClick={reason ? undefined : onCopy}
        disabled={pending}
        aria-disabled={reason ? true : undefined}
        className={SPLIT_BUTTON_MAIN_CLASS}
      >
        <CopyIcon />
      </Button>
    </ReasonTooltip>
  );
}

function ChooseSegment(props: ChooseActionProps): JSX.Element {
  const { chevronRef, reason, pending, dropdownId, dropdownOpen, onToggleDropdown } = props;
  const t = useTranslations("leadPeriod");
  return (
    <ReasonTooltip reason={reason}>
      <Button
        ref={chevronRef}
        type="button"
        variant="bare"
        aria-label={t(FILL_CHOOSE_KEY)}
        aria-controls={dropdownOpen ? dropdownId : undefined}
        aria-expanded={dropdownOpen}
        title={reason ? "" : t(FILL_CHOOSE_KEY)}
        onClick={reason ? undefined : onToggleDropdown}
        disabled={pending}
        aria-disabled={reason ? true : undefined}
        className={SPLIT_BUTTON_CHEVRON_CLASS}
      >
        <ChevronDown className="h-3 w-3" aria-hidden="true" />
      </Button>
    </ReasonTooltip>
  );
}

export function SplitButton({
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
}: FillFromControlsProps): JSX.Element {
  return (
    <div className="relative inline-flex items-center" ref={wrapRef}>
      <TooltipProvider>
        <div className={SPLIT_BUTTON_CONTAINER_CLASS}>
          <CopySegment copyRef={copyRef} reason={copyReason} pending={pending} onCopy={onCopy} />
          <ChooseSegment
            chevronRef={chevronRef}
            reason={chevronReason}
            pending={pending}
            dropdownId={dropdownId}
            dropdownOpen={dropdownOpen}
            onToggleDropdown={onToggleDropdown}
          />
        </div>
      </TooltipProvider>
    </div>
  );
}
