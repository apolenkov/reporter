"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import type { RefObject } from "react";
import type { JSX } from "react";

import { useTranslations } from "../../../../../../i18n/provider";
import type { FullscreenHandle } from "../../../../../../shared/hooks/browser/use-fullscreen";
import {
  type SlideDensity,
  SlideDensityControl,
  SlideFullscreenButton,
} from "../../../../../slides";
import { CollapseIcon } from "../lead-form-dialogs/lead-form-icons";

interface ToolbarTrailingSlotProps {
  readonly isSlidesMode: boolean;
  readonly density: SlideDensity;
  readonly onDensityChange: (density: SlideDensity) => void;
  readonly slidesFullscreen: FullscreenHandle;
  readonly fullscreenToggleRef: RefObject<HTMLButtonElement | null>;
  readonly groupExpanded: boolean;
  readonly setGroupExpanded: (update: (previous: boolean) => boolean) => void;
}

// The trailing cluster keeps density beside fullscreen in slides mode. In edit
// mode it holds collapse/expand-all: the slot stays reserved so adding or
// removing records in-session never shifts the row.
export function ToolbarTrailingSlot({
  isSlidesMode,
  density,
  onDensityChange,
  slidesFullscreen,
  fullscreenToggleRef,
  groupExpanded,
  setGroupExpanded,
}: ToolbarTrailingSlotProps): JSX.Element {
  if (isSlidesMode) {
    return (
      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
        <SlideDensityControl value={density} onChange={onDensityChange} />
        <SlideFullscreenButton
          isFullscreen={slidesFullscreen.isFullscreen}
          onToggle={slidesFullscreen.toggle}
          buttonRef={fullscreenToggleRef}
        />
      </div>
    );
  }

  return <CollapseAllButton groupExpanded={groupExpanded} setGroupExpanded={setGroupExpanded} />;
}

function CollapseAllButton({
  groupExpanded,
  setGroupExpanded,
}: Pick<ToolbarTrailingSlotProps, "groupExpanded" | "setGroupExpanded">) {
  const t = useTranslations("leadHeader");
  const collapseAllLabel = groupExpanded ? t("toolbar.collapseAll") : t("toolbar.expandAll");

  return (
    <Button
      type="button"
      variant="outline"
      size="icon-sm"
      onClick={() => {
        setGroupExpanded((prev) => !prev);
      }}
      aria-label={collapseAllLabel}
      title={collapseAllLabel}
    >
      <CollapseIcon />
    </Button>
  );
}
