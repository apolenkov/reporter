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

function FullscreenIcon({ isFullscreen }: { readonly isFullscreen: boolean }) {
  return isFullscreen ? (
    <Minimize2 className="h-4 w-4" aria-hidden="true" />
  ) : (
    <Maximize2 className="h-4 w-4" aria-hidden="true" />
  );
}

const VARIANT_LOOK = {
  default: { size: "icon-sm", className: undefined },
  floating: { size: "touch", className: "fixed top-4 right-4 z-[var(--layer-popover)]" },
} as const;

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
        {...VARIANT_LOOK[variant]}
        onClick={onToggle}
        aria-pressed={isFullscreen}
        aria-label={label}
      >
        <FullscreenIcon isFullscreen={isFullscreen} />
        {/* A rendered floating variant is always fullscreen: it only offers "Exit". */}
        {variant === "floating" && ` ${t("fullscreen.exitShort")}`}
      </Button>
    </HintTooltip>
  );
}
