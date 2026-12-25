"use client";

import { Archive } from "lucide-react";
import type { JSX } from "react";

import { useTranslations } from "../../../i18n/provider";
import { ToolbarIconButton } from "./segmented-toggle/toolbar-icon-button";

const CHECKED_CLASS =
  "cursor-pointer border-[var(--color-brand-accent)] bg-[var(--color-success)] text-[var(--color-brand-accent)]";
const UNCHECKED_CLASS =
  "cursor-pointer border-[var(--color-border)] bg-[var(--color-card)] text-[var(--color-foreground)] hover:border-[var(--color-brand-accent)] hover:text-[var(--color-brand-accent)]";

interface ArchiveToggleProps {
  readonly checked: boolean;
  readonly onChange: (checked: boolean) => void;
}

// No count badge — a number read as a call-to-action rather than a switch.
export function ArchiveToggle({ checked, onChange }: ArchiveToggleProps): JSX.Element {
  const t = useTranslations("leadRecords");
  return (
    <ToolbarIconButton
      role="switch"
      aria-checked={checked}
      aria-label={t("shared.feedback.archiveToggle")}
      // A hint that stays after the press covers the period picker on a narrow screen.
      hintOpenOnClick={false}
      // On a phone the period picker sits on the row above the switch.
      hintSide="bottom"
      onClick={() => {
        onChange(!checked);
      }}
      className={checked ? CHECKED_CLASS : UNCHECKED_CLASS}
    >
      <Archive className="h-3.5 w-3.5" aria-hidden="true" />
    </ToolbarIconButton>
  );
}
