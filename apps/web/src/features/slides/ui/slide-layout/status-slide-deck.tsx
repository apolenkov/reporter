"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import { ArrowLeft, ArrowRight } from "lucide-react";
import type { JSX, ReactNode } from "react";

import { useTranslations } from "../../../../i18n/provider";
import {
  isEditableTarget,
  matchesShortcut,
} from "../../../../shared/lib/keyboard/shortcut-registry";
import type { SectionSlideModel } from "../../model/section-slide-contracts";
import { slideArticleKey } from "../../model/section-slide-model/section-slide-pagination";
import { SlideArticle } from "../slide-article-grid/slide-article";
import type { SlideRowActivateHandler } from "../slide-article-grid/slide-article-rows";
import { SlideEmptyState } from "../slide-article-grid/slide-empty-state";

interface StatusSlideDeckProps {
  readonly slides: readonly SectionSlideModel[];
  readonly selectedIndex: number;
  readonly onSelect: (index: number) => void;
  readonly toolbar?: ReactNode;
  readonly heroControls?: ReactNode;
  readonly onRowActivate?: SlideRowActivateHandler | undefined;
}

function selectedSlide(
  slides: readonly SectionSlideModel[],
  index: number,
): SectionSlideModel | undefined {
  return index >= 0 && index < slides.length ? slides[index] : undefined;
}

// Arrow keys page the deck, except while a form control has focus or a
// modifier is held: Ctrl/Meta/Alt/Shift+Arrow belongs to the browser and AT
// (Find, word/selection movement, reading commands), so the deck leaves the
// event unprevented and emits no index for it. On an empty deck
// navigation is a no-op: no index (including -1) is emitted.
function makeArrowKeyHandler(
  selectedIndex: number,
  count: number,
  onSelect: (index: number) => void,
) {
  return (e: React.KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
    if (isEditableTarget(e.target)) return;
    if (count === 0) return;
    if (matchesShortcut(e, "slidesNext")) {
      e.preventDefault();
      onSelect(Math.min(selectedIndex + 1, count - 1));
    }
    if (matchesShortcut(e, "slidesPrev")) {
      e.preventDefault();
      onSelect(Math.max(selectedIndex - 1, 0));
    }
  };
}

function LeadCarouselControls({
  selectedIndex,
  total,
  onSelect,
}: {
  readonly selectedIndex: number;
  readonly total: number;
  readonly onSelect: (index: number) => void;
}) {
  const t = useTranslations("siteSlides");
  return (
    <div
      className="flex items-center justify-center gap-3"
      role="group"
      aria-label={t("carousel.controlsAria")}
    >
      <Button
        type="button"
        variant="outline"
        size="icon-touch"
        onClick={() => onSelect(selectedIndex - 1)}
        disabled={selectedIndex <= 0}
        aria-label={t("carousel.previousSlide")}
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
      </Button>
      <span
        aria-live="polite"
        className="min-w-14 text-center text-sm font-semibold text-[var(--color-muted-foreground)]"
      >
        {selectedIndex + 1} / {total}
      </span>
      <Button
        type="button"
        variant="outline"
        size="icon-touch"
        onClick={() => onSelect(selectedIndex + 1)}
        disabled={selectedIndex >= total - 1}
        aria-label={t("carousel.nextSlide")}
      >
        <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </Button>
    </div>
  );
}

// Toolbar + either the empty state or the navigable article.
function DeckBody(props: StatusSlideDeckProps) {
  const t = useTranslations("siteSlides");
  const slide = selectedSlide(props.slides, props.selectedIndex);

  return (
    <>
      {props.toolbar ? <div>{props.toolbar}</div> : null}

      {!slide ? (
        <SlideEmptyState title={t("empty.noSlidesTitle")} message={t("empty.noSlidesMessage")} />
      ) : (
        <>
          <LeadCarouselControls
            selectedIndex={props.selectedIndex}
            total={props.slides.length}
            onSelect={props.onSelect}
          />

          {/* Keying by slide id + page remounts the article on navigation,
              resetting any article-local state for the next page. */}
          <div
            className="relative max-w-full min-w-0 overflow-x-auto"
            data-testid="lead-slide-scroll-host"
          >
            <SlideArticle
              key={slideArticleKey(slide)}
              slide={slide}
              heroControls={props.heroControls}
              onRowActivate={props.onRowActivate}
            />
          </div>
        </>
      )}
    </>
  );
}

export function StatusSlideDeck(props: StatusSlideDeckProps): JSX.Element {
  const t = useTranslations("siteSlides");
  return (
    <section
      className="max-w-full min-w-0 space-y-3 focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] focus-visible:outline-none"
      data-testid="lead-slides-deck"
      data-layout-key="status-slide-deck"
      data-layout-stability="position-width"
      aria-label={t("carousel.deckAria")}
      role="group"
      tabIndex={0}
      onKeyDown={makeArrowKeyHandler(props.selectedIndex, props.slides.length, props.onSelect)}
    >
      <DeckBody {...props} />
    </section>
  );
}
