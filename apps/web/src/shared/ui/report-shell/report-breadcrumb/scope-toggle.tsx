"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import { type JSX, useRef } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { segmentClassName, SegmentedToggle } from "../segmented-toggle/segmented-toggle";

export type ScopeValue = "own" | "product" | "lead";

// Generic over the allowed subset so a product/lead-only surface can pass its
// narrowed setter. allowedScopes is REQUIRED: a defaulted full list could feed
// "own" into a narrowed onChange.
interface ScopeToggleProps<T extends ScopeValue> {
  value: T;
  onChange: (next: T) => void;
  allowedScopes: readonly T[];
  size?: "sm" | "lg";
  ariaLabel?: string;
}

// Slide layout "own" is labeled "Summary" so it is not confused with the
// toolbar's Mine/Everyone record-visibility scope. Value stays "own".
const SCOPE_LABEL_KEYS = {
  own: "scopeToggle.own",
  product: "scopeToggle.product",
  lead: "scopeToggle.lead",
} as const;

type ScopeLabelKey = (typeof SCOPE_LABEL_KEYS)[ScopeValue];

function scopeLabelKey(scope: ScopeValue): ScopeLabelKey {
  return SCOPE_LABEL_KEYS[scope];
}

// WAI-ARIA radiogroup keyboard model: arrow keys move focus to the adjacent
// radio AND select it (wrapping at the ends). Roving tabindex keeps only the
// checked radio in the tab order.
function useRadioArrowKeys<T>(options: readonly T[], onChange: (next: T) => void) {
  const buttonRefs = useRef<(HTMLButtonElement | null)[]>([]);

  function handleKeyDown(event: React.KeyboardEvent<HTMLButtonElement>, index: number): void {
    const isNext = event.key === "ArrowRight" || event.key === "ArrowDown";
    const isPrev = event.key === "ArrowLeft" || event.key === "ArrowUp";
    if (!isNext && !isPrev) return;

    event.preventDefault();
    const delta = isNext ? 1 : -1;
    const nextIndex = (index + delta + options.length) % options.length;
    const nextOption = options[nextIndex];
    if (nextOption === undefined) return;
    onChange(nextOption);
    buttonRefs.current[nextIndex]?.focus();
  }

  return { buttonRefs, handleKeyDown };
}

interface ScopeOptionProps {
  readonly checked: boolean;
  readonly tabbable: boolean;
  readonly label: string;
  readonly buttonRef: (element: HTMLButtonElement | null) => void;
  readonly onClick: () => void;
  readonly onKeyDown: (event: React.KeyboardEvent<HTMLButtonElement>) => void;
}

function ScopeOption({
  checked,
  tabbable,
  label,
  buttonRef,
  onClick,
  onKeyDown,
}: ScopeOptionProps) {
  return (
    <Button
      variant="bare"
      ref={buttonRef}
      type="button"
      role="radio"
      aria-checked={checked}
      tabIndex={tabbable ? 0 : -1}
      onClick={onClick}
      onKeyDown={onKeyDown}
      className={segmentClassName(checked)}
    >
      {label}
    </Button>
  );
}

export function ScopeToggle<T extends ScopeValue>({
  value,
  onChange,
  allowedScopes,
  size = "sm",
  ariaLabel,
}: ScopeToggleProps<T>): JSX.Element {
  const t = useTranslations("common");
  const { buttonRefs, handleKeyDown } = useRadioArrowKeys(allowedScopes, onChange);
  const resolvedAriaLabel = ariaLabel ?? t("scopeToggle.defaultAria");

  const activeIndex = allowedScopes.indexOf(value);
  return (
    <SegmentedToggle role="radiogroup" ariaLabel={resolvedAriaLabel} size={size}>
      {allowedScopes.map((s, index) => (
        <ScopeOption
          key={s}
          checked={value === s}
          tabbable={activeIndex === -1 ? index === 0 : index === activeIndex}
          label={t(scopeLabelKey(s))}
          buttonRef={(el) => {
            buttonRefs.current[index] = el;
          }}
          onClick={() => onChange(s)}
          onKeyDown={(event) => handleKeyDown(event, index)}
        />
      ))}
    </SegmentedToggle>
  );
}
