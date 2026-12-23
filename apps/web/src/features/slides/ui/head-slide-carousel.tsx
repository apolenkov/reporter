"use client";

import { type CanonicalStatus, trafficLightToCanonical } from "@weeklyreport/shared";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { ArrowLeft, ArrowRight, CircleDashed, type LucideIcon } from "lucide-react";
import { type JSX, type Ref, useEffect, useRef } from "react";

import { useAppLocale, useTranslations } from "../../../i18n/provider";
import { statusIcon, statusLabel } from "../../../shared/lib/status/status-presentation";
import type { SectionSlideModel, SlideTone } from "../model/section-slide-contracts";

const SLIDE_STATUS_ICONS: Readonly<Record<CanonicalStatus, LucideIcon>> = {
  blocked: statusIcon("blocked", "product"),
  "at-risk": statusIcon("at-risk", "product"),
  "on-track": statusIcon("on-track", "product"),
  empty: CircleDashed,
};

type CarouselDirection = "previous" | "next";

function toneCanonicalStatus(tone: SlideTone): CanonicalStatus {
  switch (tone) {
    case "blocked":
      return "blocked";
    case "warning":
      return "at-risk";
    case "ready":
      return "on-track";
    case "empty":
      return "empty";
  }
}

// The active article header derives its pill from grid.worstStatus; the card
// reads the same source so both show one status word.
function slideCanonicalStatus(item: SectionSlideModel): CanonicalStatus {
  return item.grid === undefined
    ? toneCanonicalStatus(item.tone)
    : trafficLightToCanonical(item.grid.worstStatus);
}

function coverageGap(
  item: SectionSlideModel,
): { readonly filled: number; readonly total: number } | null {
  const required = item.readiness.filter((entry) => entry.required);
  if (required.length === 0) return null;
  const filled = required.filter((entry) => entry.status === "ready").length;
  return filled < required.length ? { filled, total: required.length } : null;
}

interface CarouselProps {
  readonly slides: readonly SectionSlideModel[];
  readonly selectedIndex: number;
  readonly onSelect: (index: number) => void;
}

function neighbourIndex(direction: CarouselDirection, { slides, selectedIndex }: CarouselProps) {
  return direction === "previous"
    ? Math.max(selectedIndex - 1, 0)
    : Math.min(selectedIndex + 1, Math.max(slides.length - 1, 0));
}

function reachedEnd(direction: CarouselDirection, { slides, selectedIndex }: CarouselProps) {
  if (slides.length === 0) return true;
  return direction === "previous" ? selectedIndex <= 0 : selectedIndex >= slides.length - 1;
}

function CarouselArrow({
  direction,
  ...carousel
}: CarouselProps & { readonly direction: CarouselDirection }) {
  const t = useTranslations("siteSlides");
  const Icon = direction === "previous" ? ArrowLeft : ArrowRight;
  return (
    <Button
      type="button"
      variant="outline"
      size="icon-touch"
      onClick={() => {
        carousel.onSelect(neighbourIndex(direction, carousel));
      }}
      disabled={reachedEnd(direction, carousel)}
      aria-label={direction === "previous" ? t("carousel.previousSlide") : t("carousel.nextSlide")}
    >
      <Icon className="h-4 w-4" aria-hidden="true" />
    </Button>
  );
}

function CardStatus({ item }: { readonly item: SectionSlideModel }) {
  const locale = useAppLocale();
  const canonical = slideCanonicalStatus(item);
  const StatusIcon = SLIDE_STATUS_ICONS[canonical];
  return (
    <span
      data-testid="head-slide-status"
      className="flex items-center gap-1.5 text-xs font-medium text-[var(--color-foreground)]"
    >
      <StatusIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      {statusLabel(canonical, "worstPill", locale)}
    </span>
  );
}

function CardContent({ item }: { readonly item: SectionSlideModel }) {
  const t = useTranslations("siteSlides");
  const gap = coverageGap(item);
  return (
    <>
      <span className="line-clamp-2 break-words hyphens-auto text-sm font-semibold text-[var(--color-foreground)]">
        {item.ownerName}
      </span>
      <span className="truncate text-xs text-[var(--color-muted-foreground)]">
        {item.pageLabel ??
          (item.products.length > 0 ? item.products.join(" / ") : t("carousel.noProductScope"))}
      </span>
      <CardStatus item={item} />
      {gap === null ? null : (
        <span
          data-testid="head-slide-coverage"
          className="text-xs text-[var(--color-muted-foreground)]"
        >
          {t("carousel.filledCount", { filled: gap.filled, total: gap.total })}
        </span>
      )}
    </>
  );
}

const CARD_CLASS =
  "flex w-45 shrink-0 snap-start flex-col gap-1 rounded-[var(--radius)] border px-3 py-2.5 text-left transition-colors";
const SELECTED_CARD_CLASS =
  "border-[var(--color-brand-accent)] bg-[var(--color-card)] shadow-[var(--shadow-slide-card-selected)]";
const IDLE_CARD_CLASS =
  "border-[var(--card-surface-border)] bg-[var(--color-card)] hover:border-[var(--color-border)]";

interface SlideCardProps {
  readonly item: SectionSlideModel;
  readonly index: number;
  readonly selected: boolean;
  readonly selectedCardRef: Ref<HTMLButtonElement>;
  readonly onSelect: (index: number) => void;
}

function SlideCard({ item, index, selected, selectedCardRef, onSelect }: SlideCardProps) {
  return (
    <Button
      variant="bare"
      ref={selected ? selectedCardRef : undefined}
      type="button"
      onClick={() => {
        onSelect(index);
      }}
      aria-current={selected ? "true" : undefined}
      data-testid={`head-slide-card-${index}`}
      className={[CARD_CLASS, selected ? SELECTED_CARD_CLASS : IDLE_CARD_CLASS].join(" ")}
    >
      <CardContent item={item} />
    </Button>
  );
}

function keepSelectedCardVisible(viewport: HTMLDivElement, selectedCard: HTMLButtonElement): void {
  const viewportRect = viewport.getBoundingClientRect();
  const selectedCardRect = selectedCard.getBoundingClientRect();
  const currentScrollLeft = viewport.scrollLeft;
  // Match snap-start so snapping cannot undo a right-edge visibility scroll.
  const targetScrollLeft =
    selectedCardRect.left < viewportRect.left || selectedCardRect.right > viewportRect.right
      ? currentScrollLeft + selectedCardRect.left - viewportRect.left
      : currentScrollLeft;
  if (targetScrollLeft === currentScrollLeft) return;

  const prefersReducedMotion =
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  viewport.scrollTo({
    left: Math.max(targetScrollLeft, 0),
    behavior: prefersReducedMotion ? "auto" : "smooth",
  });
}

function useSelectedCardInView(selectedIndex: number) {
  const selectedCardRef = useRef<HTMLButtonElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const viewport = viewportRef.current;
    const selectedCard = selectedCardRef.current;
    if (!viewport || !selectedCard) return;
    keepSelectedCardVisible(viewport, selectedCard);
  }, [selectedIndex]);
  return { selectedCardRef, viewportRef };
}

function CardStrip({ slides, selectedIndex, onSelect }: CarouselProps) {
  const { selectedCardRef, viewportRef } = useSelectedCardInView(selectedIndex);
  return (
    <div
      ref={viewportRef}
      className="min-w-0 flex-1 snap-x snap-mandatory overflow-x-auto pb-1 motion-safe:scroll-smooth"
      data-testid="head-slide-carousel-viewport"
    >
      <div className="flex gap-2">
        {slides.map((item, index) => (
          <SlideCard
            key={`${item.id}:${item.pageIndex ?? 0}`}
            item={item}
            index={index}
            selected={index === selectedIndex}
            selectedCardRef={selectedCardRef}
            onSelect={onSelect}
          />
        ))}
      </div>
    </div>
  );
}

function CarouselCounter({ current, total }: { readonly current: number; readonly total: number }) {
  if (total === 0) return null;
  return (
    <span
      data-testid="head-slide-counter"
      aria-live="polite"
      className="self-center text-sm font-semibold text-[var(--color-muted-foreground)]"
    >
      {current} / {total}
    </span>
  );
}

export function HeadSlideCarousel(props: CarouselProps): JSX.Element {
  const { slides, selectedIndex } = props;
  const t = useTranslations("siteSlides");
  return (
    <div
      className="flex min-w-0 flex-col gap-1.5"
      data-testid="head-slide-carousel"
      role="group"
      aria-label={t("carousel.groupAria")}
    >
      <div className="flex min-w-0 items-center gap-2">
        <CarouselArrow direction="previous" {...props} />
        <CardStrip {...props} />
        <CarouselArrow direction="next" {...props} />
      </div>
      <CarouselCounter current={selectedIndex + 1} total={slides.length} />
    </div>
  );
}
