"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import type { JSX, Ref } from "react";

import { useTranslations } from "../../../../i18n/provider";

interface SlideFullscreenButtonProps {
  readonly isFullscreen: boolean;
  readonly onToggle: () => void;
  // Focus return target for useFullscreen.
  readonly buttonRef?: Ref<HTMLButtonElement> | undefined;
}

// Presentational only: one deck-level useFullscreen owner so a second control never double-toggles.
export function SlideFullscreenButton({
  isFullscreen,
  onToggle,
  buttonRef,
}: SlideFullscreenButtonProps): JSX.Element {
  const t = useTranslations("siteSlides");
  return (
    <Button
      ref={buttonRef}
      type="button"
      variant="ghost"
      onClick={onToggle}
      aria-pressed={isFullscreen}
      className="font-semibold text-[var(--color-primary)]"
    >
      {isFullscreen ? t("meeting.exit") : t("fullscreen.enter")}
    </Button>
  );
}
