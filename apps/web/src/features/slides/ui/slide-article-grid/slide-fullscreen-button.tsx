"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import { Minimize2 } from "lucide-react";
import type { JSX, Ref } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { HintTooltip } from "../../../../shared/ui/report-shell/reason-tooltip";

interface SlideFullscreenButtonProps {
  readonly isFullscreen: boolean;
  readonly onToggle: () => void;
  readonly variant?: "default" | "floating";
  // Focus return target for useFullscreen; never the floating pill (it unmounts).
  readonly buttonRef?: Ref<HTMLButtonElement>;
}

// Presentational only: one deck-level useFullscreen owner so a second control never double-toggles.
export function SlideFullscreenButton({
  isFullscreen,
  onToggle,
  variant = "default",
  buttonRef,
}: SlideFullscreenButtonProps): JSX.Element | null {
  const t = useTranslations("siteSlides");
  const label = isFullscreen ? t("fullscreen.exit") : t("fullscreen.enter");
  if (variant === "default") {
    return (
      <Button
        ref={buttonRef}
        type="button"
        variant="ghost"
        onClick={onToggle}
        aria-pressed={isFullscreen}
        className="font-semibold text-[var(--color-primary)]"
      >
        {label}
      </Button>
    );
  }
  if (!isFullscreen) return null;
  // The floating control of a deck that has no bar: visible only in full screen.
  return (
    <HintTooltip content={label}>
      <Button
        type="button"
        variant="outline"
        size="touch"
        className="fixed top-4 right-4 z-[var(--layer-popover)]"
        onClick={onToggle}
        aria-pressed={isFullscreen}
        aria-label={label}
      >
        <Minimize2 className="h-4 w-4" aria-hidden="true" />
        {` ${t("fullscreen.exitShort")}`}
      </Button>
    </HintTooltip>
  );
}
