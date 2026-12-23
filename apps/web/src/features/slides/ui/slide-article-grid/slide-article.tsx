"use client";

import type { JSX, ReactNode } from "react";

import { useTranslations } from "../../../../i18n/provider";
import type { SectionSlideModel } from "../../model/section-slide-contracts";
import type { GridAuthor, SlideGridModel } from "../../model/slide-grid-authors/slide-grid-model";
import {
  collectRowTones,
  collectStageNames,
} from "../../model/slide-grid-authors/slide-grid-model";
import { SLIDE_ARTICLE_LAYOUT_KEY, SLIDE_CANVAS_CLASS } from "../slide-layout/slide-layout";
import { SlideStatusLegend } from "../slide-layout/slide-row-marks";
import { SlideColumnHeaderRow, SlideProductCard } from "./slide-article-grid";
import { SlideGridHeader, SlideLegend, SlidePriorityStrip } from "./slide-article-header";
import { type SlideRowActivateHandler, StageLegend } from "./slide-article-rows";

// Activity-feed fallback slides carry no section or grid, so only their
// available identity is rendered.
function ActivityFeedSlide({ slide }: { readonly slide: SectionSlideModel }) {
  return (
    <article
      data-layout-key={SLIDE_ARTICLE_LAYOUT_KEY}
      data-layout-stability="position-width"
      className="slide-canvas mx-auto w-full min-h-[var(--slide-canvas-min-h)] min-w-0 max-w-[var(--slide-canvas-max-w)] rounded-[var(--radius)] border border-[var(--card-surface-border)] bg-[var(--color-card)] p-5 shadow-[0_1px_2px_var(--color-border-subtle)] lg:min-w-[var(--slide-canvas-min-w)]"
    >
      <h2 className="break-words text-xl font-semibold text-[var(--color-foreground)]">
        {slide.ownerName}
      </h2>
    </article>
  );
}

function SlideProductList({
  grid,
  authorsById,
  hideProductName,
  onRowActivate,
}: {
  readonly grid: SlideGridModel;
  readonly authorsById: ReadonlyMap<string, GridAuthor>;
  readonly hideProductName: boolean;
  readonly onRowActivate?: SlideRowActivateHandler | undefined;
}) {
  const t = useTranslations("siteSlides");
  return (
    <div className="flex flex-1 flex-col gap-3">
      {grid.products.map((card) => (
        <SlideProductCard
          key={card.id}
          card={card}
          authorsById={authorsById}
          hideProductName={hideProductName}
          onRowActivate={onRowActivate}
        />
      ))}
      {grid.products.length === 0 && (
        <p className="text-sm text-[var(--color-muted-foreground)]">
          {t("empty.noProductsOnSlide")}
        </p>
      )}
    </div>
  );
}

// Shared auto-height canvas; wider decks own horizontal overflow below the desktop minimum.
export function SlideArticle({
  slide,
  heroControls,
  onRowActivate,
}: {
  readonly slide: SectionSlideModel;
  readonly heroControls?: ReactNode;
  readonly onRowActivate?: SlideRowActivateHandler | undefined;
}): JSX.Element {
  const grid = slide.grid;

  if (grid === undefined) {
    return <ActivityFeedSlide slide={slide} />;
  }

  const authorsById = new Map(grid.authors.map((a) => [a.id, a]));
  const singleProduct = grid.products.length === 1;
  const hideProductName = slide.ownerRole === "product" && singleProduct;

  return (
    <article
      data-testid="slide-article"
      data-layout-key={SLIDE_ARTICLE_LAYOUT_KEY}
      data-layout-stability="position-width"
      className={SLIDE_CANVAS_CLASS}
    >
      <SlideGridHeader
        ownerName={slide.ownerName}
        grid={grid}
        heroControls={heroControls}
        pageLabel={slide.pageLabel}
      />
      <SlidePriorityStrip grid={grid} authorsById={authorsById} hideProductName={hideProductName} />
      <SlideColumnHeaderRow />
      <SlideProductList
        grid={grid}
        authorsById={authorsById}
        hideProductName={hideProductName}
        onRowActivate={onRowActivate}
      />
      <SlideLegend
        authors={
          grid.showOwnerMarks ? grid.authors : grid.authors.filter(({ isOwner }) => !isOwner)
        }
      />
      <SlideStatusLegend tones={collectRowTones(grid)} />
      <StageLegend stageNames={collectStageNames(grid)} />
    </article>
  );
}
