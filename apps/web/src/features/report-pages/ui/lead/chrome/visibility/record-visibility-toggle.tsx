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

interface VisibilityOptionProps {
  readonly option: (typeof RECORD_VISIBILITY_OPTIONS)[number];
  readonly label: string;
  readonly pressed: boolean;
  readonly disabled: boolean;
  readonly desktopLabels: boolean;
  readonly spelled: boolean;
  readonly onChange: (next: RecordVisibility) => void;
}

function VisibilityOption(props: VisibilityOptionProps) {
  const { option, label, pressed, desktopLabels, spelled } = props;
  const autoLabelClassName = desktopLabels ? "sr-only lg:not-sr-only" : "sr-only";
  return (
    <HintTooltip content={label}>
      <Button
        variant="bare"
        type="button"
        aria-pressed={pressed}
        aria-label={label}
        disabled={props.disabled}
        onClick={() => {
          props.onChange(option.key);
        }}
        className={segmentClassName(pressed, {
          iconOnly: !spelled,
          desktopLabels,
        })}
      >
        {spelled ? null : <option.Icon className="h-4 w-4" aria-hidden="true" />}
        <span className={spelled ? "whitespace-nowrap" : autoLabelClassName}>{label}</span>
      </Button>
    </HintTooltip>
  );
}

interface RecordVisibilityToggleProps {
  readonly value: RecordVisibility;
  readonly onChange: (next: RecordVisibility) => void;
  // Foreign slide decks force Mine so co-owner rows never merge onto another deck.
  readonly disabled?: boolean;
  // Icon-only on narrow screens; desktopLabels restores "Mine only"/"Everyone"
  // at lg so the toggle reads as a segmented control, not a filled button.
  readonly desktopLabels?: boolean;
  // "always" shows the words instead of the icons, for a menu with room for them.
  readonly labels?: "auto" | "always";
}

// View-only: changes what the lead sees, never what is submitted/published.
export function RecordVisibilityToggle({
  value,
  onChange,
  disabled = false,
  desktopLabels = false,
  labels = "auto",
}: RecordVisibilityToggleProps): JSX.Element {
  const t = useTranslations("leadHeader");
  return (
    <SegmentedToggle ariaLabel={t("toolbar.visibility")} fill={labels === "always"}>
      {RECORD_VISIBILITY_OPTIONS.map((option) => (
        <VisibilityOption
          key={option.key}
          option={option}
          label={option.key === "mine" ? t("toolbar.mineOnly") : t("toolbar.everyone")}
          pressed={value === option.key}
          disabled={disabled}
          desktopLabels={desktopLabels}
          spelled={labels === "always"}
          onChange={onChange}
        />
      ))}
    </SegmentedToggle>
  );
}
