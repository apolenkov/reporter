"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import { Maximize2, Minimize2 } from "lucide-react";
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
  if (variant === "floating" && !isFullscreen) return null;

  // Floating overlay keeps its labeled pill; the in-toolbar default is an
  // icon-only square at the shared toolbar height so it matches the other
  // controls (the label survives as aria-label + tooltip).
  const label = isFullscreen ? t("fullscreen.exit") : t("fullscreen.enter");

  return (
    <HintTooltip content={label}>
      <Button
        ref={buttonRef}
        type="button"
        variant="outline"
        size={variant === "floating" ? "touch" : "icon-sm"}
        className={
          variant === "floating" ? "fixed top-4 right-4 z-[var(--layer-popover)]" : undefined
        }
        onClick={onToggle}
        aria-pressed={isFullscreen}
        aria-label={label}
      >
        {isFullscreen ? (
          <Minimize2 className="h-4 w-4" aria-hidden="true" />
        ) : (
          <Maximize2 className="h-4 w-4" aria-hidden="true" />
        )}
        {/* The self-gate above means a rendered floating variant is always
            fullscreen — the pill only ever needs to offer "Exit". */}
        {variant === "floating" && ` ${t("fullscreen.exitShort")}`}
      </Button>
    </HintTooltip>
  );
}
