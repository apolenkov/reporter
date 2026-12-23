"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import {
  segmentClassName,
  SegmentedToggle,
} from "../../../../shared/ui/report-shell/segmented-toggle/segmented-toggle";
import type { SlideDensity } from "../../model/section-slide-model/slide-density-pagination";

const DENSITIES: readonly SlideDensity[] = ["document", "presentation"];

function DensityOption({
  density,
  active,
  onChange,
}: {
  readonly density: SlideDensity;
  readonly active: boolean;
  readonly onChange: (density: SlideDensity) => void;
}) {
  const t = useTranslations("siteSlides");
  return (
    <Button
      variant="bare"
      type="button"
      aria-pressed={active}
      onClick={() => {
        onChange(density);
      }}
      className={segmentClassName(active)}
    >
      {t(`density.${density}`)}
    </Button>
  );
}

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
      <SegmentedToggle ariaLabel={t("density.ariaLabel")} wraps>
        {DENSITIES.map((density) => (
          <DensityOption
            key={density}
            density={density}
            active={density === value}
            onChange={onChange}
          />
        ))}
      </SegmentedToggle>
    </div>
  );
}
