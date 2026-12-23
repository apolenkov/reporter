"use client";

import type { JSX } from "react";

import { Button } from "../button";

/** One selectable segment value and its visible label. */
export interface SegmentedChoiceOption<T extends string> {
  /** Value submitted by the segment. */
  readonly value: T;
  /** Visible localized label for the segment. */
  readonly label: string;
}

interface SegmentedChoiceProps<T extends string> {
  readonly label: string;
  readonly options: readonly SegmentedChoiceOption<T>[];
  readonly value: T | null;
  readonly disabled?: boolean | undefined;
  readonly describedBy?: string | undefined;
  readonly onChange: (value: T) => void;
}

/**
 * One-press segmented choice: every option stays reachable, exposes its
 * pressed state (`aria-pressed`) and shares the 44px phone target floor.
 */
export function SegmentedChoice<T extends string>({
  label,
  options,
  value,
  disabled = false,
  describedBy,
  onChange,
}: SegmentedChoiceProps<T>): JSX.Element {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map((option) => (
        <Button
          key={option.value}
          type="button"
          variant="outline"
          size="sm"
          aria-pressed={value === option.value}
          aria-describedby={describedBy}
          disabled={disabled}
          onClick={() => {
            onChange(option.value);
          }}
          className="aria-pressed:border-[var(--color-toggle-active)] aria-pressed:bg-[var(--color-toggle-active)] aria-pressed:text-[var(--color-primary-foreground)]"
        >
          {option.label}
        </Button>
      ))}
    </div>
  );
}
