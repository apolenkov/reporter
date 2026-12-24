"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";

interface SlideShowBarProps {
  readonly index: number;
  readonly total: number;
  readonly onGo: (index: number) => void;
  readonly onExit: () => void;
}

// At an edge the buttons stay focusable: a disabled one would drop the focus, and
// with it the arrow keys of the show.
function Pager({ index, total, onGo }: Omit<SlideShowBarProps, "onExit">) {
  const t = useTranslations("siteSlides");
  return (
    <div role="group" aria-label={t("carousel.controlsAria")} className="flex items-center gap-3">
      <Button
        type="button"
        variant="ghost"
        size="icon-touch"
        onClick={() => {
          onGo(index - 1);
        }}
        aria-disabled={index <= 0}
        aria-label={t("carousel.previousSlide")}
      >
        <ChevronLeft className="h-5 w-5" aria-hidden="true" />
      </Button>
      <span className="text-center text-lg">
        {t("meeting.slideNumber", { current: index + 1, total })}
      </span>
      <Button
        type="button"
        variant="ghost"
        size="icon-touch"
        onClick={() => {
          onGo(index + 1);
        }}
        aria-disabled={index >= total - 1}
        aria-label={t("carousel.nextSlide")}
      >
        <ChevronRight className="h-5 w-5" aria-hidden="true" />
      </Button>
    </div>
  );
}

/** The bar of the slide show: always visible, below the slide and never over it. */
export function SlideShowBar({ onExit, ...pager }: SlideShowBarProps): JSX.Element {
  const t = useTranslations("siteSlides");
  return (
    <div className="relative flex min-h-12.5 shrink-0 items-center justify-between gap-2 border-t border-[var(--color-border)] bg-[var(--color-surface-muted)] px-3 sm:justify-center print:hidden">
      <Pager {...pager} />
      <Button
        type="button"
        variant="ghost"
        onClick={onExit}
        className="text-lg font-semibold text-[var(--color-primary)] sm:absolute sm:right-7"
      >
        <span className="sm:hidden">{t("meeting.exitShort")}</span>
        <span className="hidden sm:inline">{t("meeting.exit")}</span>
      </Button>
    </div>
  );
}
