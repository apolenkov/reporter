"use client";

import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import type { SlideDensity } from "../../model/section-slide-model/slide-density-pagination";

const DENSITIES: readonly SlideDensity[] = ["document", "presentation"];

export function SlideDensityControl({
  value,
  onChange,
}: {
  readonly value: SlideDensity;
  readonly onChange: (density: SlideDensity) => void;
}): JSX.Element {
  const t = useTranslations("siteSlides");
  return (
    <div className="inline-flex max-w-full flex-wrap items-center gap-1.5">
      {/* Muted caption nests this second segmented group in the toolbar —
          next to the view-mode pill it otherwise reads as a peer toggle. */}
      <span className="text-compact font-medium text-[var(--color-muted-foreground)]">
        {t("density.format")}
      </span>
      <div
        role="group"
        aria-label={t("density.ariaLabel")}
        className="inline-flex max-w-full flex-wrap rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-card)] p-1"
      >
        {DENSITIES.map((density) => {
          const active = density === value;
          return (
            <button
              key={density}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(density)}
              className={`inline-flex min-h-[var(--toolbar-control-h)] items-center justify-center rounded-[var(--radius-pill)] px-3 text-compact font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] focus-visible:ring-offset-2 ${
                active
                  ? "bg-[var(--color-toggle-active)] text-[var(--color-primary-foreground)]"
                  : "text-[var(--color-muted-foreground)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-foreground)]"
              }`}
            >
              {t(`density.${density}`)}
            </button>
          );
        })}
      </div>
    </div>
  );
}
