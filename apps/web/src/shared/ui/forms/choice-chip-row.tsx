"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import type { LucideIcon } from "lucide-react";
import type { JSX } from "react";

import { useTranslations } from "../../../i18n/provider";
import { useFormKeys } from "../../lib/keyboard/form-keys";

export interface ChipChoice<T extends string> {
  readonly value: T;
  readonly label: string;
  readonly icon?: LucideIcon;
  readonly bg: string;
  readonly color: string;
  readonly border: string;
}

interface ChoiceChipRowProps<T extends string> {
  readonly choices: readonly ChipChoice<T>[];
  readonly value: T;
  readonly onSelect: (value: T) => void;
  readonly ariaLabelledBy?: string | undefined;
  readonly ariaDescribedBy?: string | undefined;
}

const CHIP_IDLE_BORDER = "var(--color-border-strong)";

function chipStyle(
  choice: ChipChoice<string>,
  selected: boolean,
): { readonly background: string; readonly color: string; readonly border: string } {
  return {
    background: selected ? choice.bg : "transparent",
    color: selected ? choice.color : "var(--color-foreground)",
    border: `1.5px solid ${selected ? choice.border : CHIP_IDLE_BORDER}`,
  };
}

function Chip<T extends string>({
  choice,
  selected,
  onSelect,
}: {
  readonly choice: ChipChoice<T>;
  readonly selected: boolean;
  readonly onSelect: (value: T) => void;
}) {
  const { icon: Icon } = choice;
  const onKeyDown = useFormKeys();
  return (
    <Button
      variant="bare"
      type="button"
      onClick={() => {
        onSelect(choice.value);
      }}
      className="inline-flex min-h-[var(--touch-target-min)] items-center gap-1 rounded-[var(--radius-pill)] px-3 py-1 text-compact font-semibold transition-[background-color,border-color,color,opacity] motion-reduce:transition-none"
      style={chipStyle(choice, selected)}
      aria-pressed={selected}
      onKeyDown={onKeyDown}
    >
      {Icon ? <Icon aria-hidden="true" className="size-3.5" /> : null}
      {choice.label}
    </Button>
  );
}

export function ChoiceChipRow<T extends string>({
  choices,
  value,
  onSelect,
  ariaLabelledBy,
  ariaDescribedBy,
}: ChoiceChipRowProps<T>): JSX.Element {
  const t = useTranslations("leadRecords");
  return (
    <div
      className="flex flex-wrap gap-2"
      role="group"
      aria-describedby={ariaDescribedBy}
      {...(ariaLabelledBy
        ? { "aria-labelledby": ariaLabelledBy }
        : { "aria-label": t("shared.forms.options") })}
    >
      {choices.map((c) => (
        <Chip key={c.value} choice={c} selected={value === c.value} onSelect={onSelect} />
      ))}
    </div>
  );
}
