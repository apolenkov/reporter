"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@weeklyreport/ui/components/ui/sheet/tooltip";
import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import type { StageStatus } from "../../../report-sections";
import { STAGE_CHIP_BOX_HEIGHT, STATUS_CONFIG } from "../../../report-sections";

// Mine-mode summary for collapsed foreign stages. It never un-hides chips or
// touches health/completeness, but is focusable so the Radix tooltip also works
// on touch and keyboard rather than relying on hover alone.
interface CollapsedStagesIndicatorProps {
  readonly reveal: readonly string[];
  // Align statuses with reveal so blocked/at-risk rows stand out; missing rows
  // fall back to neutral.
  readonly statuses: readonly StageStatus[];
  readonly colors: { readonly border: string; readonly text: string };
  readonly count: number;
}

function RevealedStages({
  reveal,
  statuses,
}: Pick<CollapsedStagesIndicatorProps, "reveal" | "statuses">) {
  return reveal.map((line, idx) => {
    // Colour each row by stage status (STATUS_CONFIG); status is already
    // in text/aria-label, so the leading dot is decorative.
    const status = statuses[idx] ?? "empty";
    const color = STATUS_CONFIG[status].text;
    return (
      <div key={line} className="flex items-center gap-1.5">
        <span
          aria-hidden="true"
          className="inline-block h-1.5 w-1.5 shrink-0 rounded-full"
          style={{ backgroundColor: color }}
        />
        <span style={{ color }}>{line}</span>
      </div>
    );
  });
}

const COLLAPSED_BUTTON_CLASS =
  "col-span-full inline-flex min-h-[var(--touch-target-min)] w-full cursor-pointer items-center justify-center rounded-[var(--radius-pill)] border border-dashed px-3 text-compact font-medium lg:col-auto lg:min-h-0 lg:w-auto";

// Light popover surface (scoped override); hideArrow avoids the dark default arrow.
function RevealedStagesPopup({
  reveal,
  statuses,
}: Pick<CollapsedStagesIndicatorProps, "reveal" | "statuses">) {
  return (
    <TooltipContent
      hideArrow
      className="border bg-popover text-left text-popover-foreground shadow-md"
    >
      <RevealedStages reveal={reveal} statuses={statuses} />
    </TooltipContent>
  );
}

export function CollapsedStagesIndicator({
  reveal,
  statuses,
  colors,
  count,
}: CollapsedStagesIndicatorProps): JSX.Element {
  const t = useTranslations("leadBoard");
  const more = t("collapsedStages.more", { count });
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="bare"
          data-testid="collapsed-stages-indicator"
          aria-label={t("collapsedStages.aria", { more, stages: reveal.join(", ") })}
          className={COLLAPSED_BUTTON_CLASS}
          style={{ height: STAGE_CHIP_BOX_HEIGHT, borderColor: colors.border, color: colors.text }}
        >
          {more}
        </Button>
      </TooltipTrigger>
      <RevealedStagesPopup reveal={reveal} statuses={statuses} />
    </Tooltip>
  );
}
