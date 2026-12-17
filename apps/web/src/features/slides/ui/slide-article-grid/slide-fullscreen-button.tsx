"use client";

import { Maximize2, Minimize2 } from "lucide-react";
import type { JSX, Ref } from "react";

import { useTranslations } from "../../../../i18n/provider";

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
  const className =
    variant === "floating"
      ? "btn-press fixed top-4 right-4 z-[var(--layer-popover)] inline-flex min-h-[var(--touch-target-min)] items-center gap-1 rounded-[var(--radius-pill)] border border-[var(--color-border-strong)] bg-[var(--color-card)] px-4 py-1.5 font-[family-name:var(--font-sans)] text-sm font-semibold text-[var(--color-foreground)] shadow-lg transition-colors hover:bg-[var(--color-surface-hover)]"
      : "btn-press inline-flex h-[var(--toolbar-control-h)] w-[var(--toolbar-control-h)] items-center justify-center rounded-[var(--radius-pill)] border border-[var(--color-border)] bg-transparent text-[var(--color-foreground)] transition-colors hover:border-[var(--color-brand-accent)] hover:text-[var(--color-brand-accent)]";

  const label = isFullscreen ? t("fullscreen.exit") : t("fullscreen.enter");

  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={onToggle}
      aria-pressed={isFullscreen}
      aria-label={label}
      title={label}
      className={className}
    >
      {isFullscreen ? (
        <Minimize2 className="h-4 w-4" aria-hidden="true" />
      ) : (
        <Maximize2 className="h-4 w-4" aria-hidden="true" />
      )}
      {/* The self-gate above means a rendered floating variant is always
          fullscreen — the pill only ever needs to offer "Exit". */}
      {variant === "floating" && ` ${t("fullscreen.exitShort")}`}
    </button>
  );
}
