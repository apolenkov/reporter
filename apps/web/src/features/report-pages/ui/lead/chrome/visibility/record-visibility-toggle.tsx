"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import { User, Users } from "lucide-react";
import type { JSX } from "react";

import { useTranslations } from "../../../../../../i18n/provider";
import { HintTooltip } from "../../../../../../shared/ui/report-shell/reason-tooltip";
import {
  segmentClassName,
  SegmentedToggle,
} from "../../../../../../shared/ui/report-shell/segmented-toggle/segmented-toggle";
import type { RecordVisibility } from "../../../../../report-sections/client";

const RECORD_VISIBILITY_OPTIONS = [
  { key: "mine", Icon: User },
  { key: "everyone", Icon: Users },
] as const satisfies readonly {
  readonly key: RecordVisibility;
  readonly Icon: typeof User;
}[];

// View-only: changes what the lead sees, never what is submitted/published.
export function RecordVisibilityToggle({
  value,
  onChange,
  disabled = false,
  desktopLabels = false,
  labels = "auto",
}: {
  readonly value: RecordVisibility;
  readonly onChange: (next: RecordVisibility) => void;
  // Foreign slide decks force Mine so co-owner rows never merge onto another deck.
  readonly disabled?: boolean;
  // Icon-only on narrow screens; desktopLabels restores "Mine only"/"Everyone"
  // at lg so the toggle reads as a segmented control, not a filled button.
  readonly desktopLabels?: boolean;
  // "always" shows the words instead of the icons, for a menu with room for them.
  readonly labels?: "auto" | "always";
}): JSX.Element {
  const t = useTranslations("leadHeader");
  const spelled = labels === "always";
  const autoLabelClassName = desktopLabels ? "sr-only lg:not-sr-only" : "sr-only";
  return (
    <SegmentedToggle ariaLabel={t("toolbar.visibility")}>
      {RECORD_VISIBILITY_OPTIONS.map((option) => {
        const label = option.key === "mine" ? t("toolbar.mineOnly") : t("toolbar.everyone");
        return (
          <HintTooltip key={option.key} content={label}>
            <Button
              variant="bare"
              type="button"
              aria-pressed={value === option.key}
              aria-label={label}
              disabled={disabled}
              onClick={() => onChange(option.key)}
              className={segmentClassName(value === option.key, {
                iconOnly: !spelled,
                desktopLabels,
              })}
            >
              {spelled ? null : <option.Icon className="h-4 w-4" aria-hidden="true" />}
              <span className={spelled ? "whitespace-nowrap" : autoLabelClassName}>{label}</span>
            </Button>
          </HintTooltip>
        );
      })}
    </SegmentedToggle>
  );
}
