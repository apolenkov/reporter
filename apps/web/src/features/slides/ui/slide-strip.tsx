"use client";

import { trafficLightToCanonical } from "@weeklyreport/shared";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { type JSX, type Ref, useEffect, useRef } from "react";

import { useAppLocale, useTranslations } from "../../../i18n/provider";
import { usePhone } from "../../../shared/hooks/viewport/use-phone";
import { statusLabel } from "../../../shared/lib/status/status-presentation";
import { StatusGlyph } from "../../../shared/ui/feedback/slide-status-badge";
import { WholeWords } from "../../../shared/ui/layout/whole-words";
import { type MeetingSlide, slideHeading } from "../model/product-scope/meeting-slide-layout";

const NO_RECORDS_TITLE = "meeting.noRecordsTitle";

interface SlideStripProps {
  readonly compact?: boolean;
  readonly slides: readonly MeetingSlide[];
  readonly selectedIndex: number;
  readonly onSelect: (index: number) => void;
}

// The two alarming words take the colour of the head of their risk card.
function wordTone(status: ReturnType<typeof trafficLightToCanonical>): string {
  if (status === "blocked") return "text-[var(--color-destructive-emphasis)]";
  if (status === "at-risk") return "text-[var(--color-status-at-risk-fg)]";
  return "text-[var(--color-foreground)]";
}

// The card reads the same source as the slide header, so both show one word.
function CardStatus({ status }: Pick<MeetingSlide["product"], "status">) {
  const locale = useAppLocale();
  const canonical = trafficLightToCanonical(status);
  return (
    <span
      data-testid="slide-card-status"
      className={`flex items-center gap-1.5 text-sm ${wordTone(canonical)}`}
    >
      <StatusGlyph status={canonical} />
      {statusLabel(canonical, "worstPill", locale)}
    </span>
  );
}

function CardScope({ slide }: { readonly slide: MeetingSlide }) {
  const t = useTranslations("siteSlides");
  const scope = slide.product.statusScope;
  if (slide.noRecords !== undefined || !scope) return null;
  return (
    <span className="text-xs text-[var(--color-muted-foreground)]">{t(`meeting.${scope}`)}</span>
  );
}

interface CardContentProps {
  readonly slide: MeetingSlide;
  readonly number: { readonly part: number; readonly total: number };
}

function CardContent(props: CardContentProps) {
  const { slide, number } = props;
  const t = useTranslations("siteSlides");
  const phone = usePhone();
  if (phone) {
    return (
      <>
        <span className="text-xs text-muted-foreground">{t("meeting.part", number)}</span>
        <span className="text-sm font-semibold">
          <WholeWords text={slideHeading(slide, t(NO_RECORDS_TITLE))} />
        </span>
      </>
    );
  }
  return <WideCardContent {...props} />;
}

function WideCardContent({ slide, number }: CardContentProps) {
  const t = useTranslations("siteSlides");
  const summary = slide.noRecords !== undefined;
  const { owner, status } = slide.product;
  return (
    <>
      <span className="line-clamp-2 min-h-[2lh] w-full text-sm font-[650] wrap-anywhere text-[var(--color-foreground)]">
        <WholeWords text={slideHeading(slide, t(NO_RECORDS_TITLE))} />
      </span>
      {owner === null || summary ? null : (
        <span
          data-testid="slide-card-owner"
          className="truncate text-xs text-[var(--color-muted-foreground)]"
        >
          {owner}
        </span>
      )}
      <CardStatus status={summary ? null : status} />
      <CardScope slide={slide} />
      <span className="text-sm text-[var(--color-muted-foreground)]">
        {t("meeting.part", number)}
      </span>
    </>
  );
}

const CARD_CLASS =
  "flex w-41.25 max-md:w-[85%] max-md:gap-0.5 shrink-0 snap-start flex-col items-start gap-2 rounded-[var(--radius)] border bg-[var(--color-card)] px-3 py-1 text-left whitespace-normal transition-colors";
const SELECTED_CARD_CLASS =
  "border-[var(--color-brand-accent)] shadow-[var(--shadow-slide-card-selected)]";
const IDLE_CARD_CLASS = "border-[var(--card-surface-border)] hover:border-[var(--color-border)]";

interface SlideCardProps extends SlideStripProps {
  readonly slide: MeetingSlide;
  readonly index: number;
  readonly selectedCardRef: Ref<HTMLButtonElement>;
}

function SlideCard({ slide, index, selectedCardRef, ...strip }: SlideCardProps) {
  const selected = index === strip.selectedIndex;
  const t = useTranslations("siteSlides");
  const heading = slideHeading(slide, t(NO_RECORDS_TITLE));
  const label = `${String(index + 1)}. ${heading}`;
  const base = strip.compact
    ? "min-h-11 min-w-0 snap-start rounded-[var(--radius)] border px-3 text-sm"
    : CARD_CLASS;
  return (
    <Button
      variant="bare"
      ref={selected ? selectedCardRef : undefined}
      type="button"
      onClick={() => {
        strip.onSelect(index);
      }}
      aria-current={selected ? "true" : undefined}
      data-testid={`slide-card-${String(index)}`}
      className={`${base} ${selected ? SELECTED_CARD_CLASS : IDLE_CARD_CLASS}`}
    >
      {strip.compact ? (
        <span className="block max-w-full truncate" title={heading}>
          {label}
        </span>
      ) : (
        <CardContent slide={slide} number={{ part: index + 1, total: strip.slides.length }} />
      )}
    </Button>
  );
}

function cardScrollBehavior(focused: boolean): ScrollBehavior {
  if (focused) return "instant";
  const prefersReducedMotion =
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  return prefersReducedMotion ? "auto" : "smooth";
}

function keepCardVisible(viewport: HTMLDivElement, card: HTMLButtonElement, focused = false): void {
  const viewportRect = viewport.getBoundingClientRect();
  const selectedCardRect = card.getBoundingClientRect();
  const currentScrollLeft = viewport.scrollLeft;
  // Match snap-start so snapping cannot undo a right-edge visibility scroll.
  const targetScrollLeft =
    selectedCardRect.left < viewportRect.left || selectedCardRect.right > viewportRect.right
      ? currentScrollLeft + selectedCardRect.left - viewportRect.left
      : currentScrollLeft;
  if (targetScrollLeft === currentScrollLeft) return;

  viewport.scrollTo({
    left: Math.max(targetScrollLeft, 0),
    behavior: cardScrollBehavior(focused),
  });
}

// Keyboard focus on another button of this strip follows a real selection change,
// otherwise Enter re-activates the slide the arrow keys have just left behind.
// Pointer focus and focus outside the strip keep their place; the existing
// strip onFocus scrolls the moved focus, so preventScroll avoids a second scroll.
function followKeyboardFocus(viewport: HTMLDivElement, selectedCard: HTMLButtonElement): boolean {
  const focused = selectedCard.ownerDocument.activeElement;
  const follows =
    focused instanceof HTMLButtonElement &&
    focused !== selectedCard &&
    viewport.contains(focused) &&
    focused.matches(":focus-visible");
  if (!follows) return false;
  selectedCard.focus({ preventScroll: true });
  return true;
}

function useSelectedCardInView(selectedIndex: number) {
  const selectedCardRef = useRef<HTMLButtonElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  // A repeated effect run without a real index change must not move focus.
  const lastIndexRef = useRef(selectedIndex);

  useEffect(() => {
    const viewport = viewportRef.current;
    const selectedCard = selectedCardRef.current;
    if (!viewport || !selectedCard) return;
    const indexChanged = lastIndexRef.current !== selectedIndex;
    lastIndexRef.current = selectedIndex;
    if (indexChanged && followKeyboardFocus(viewport, selectedCard)) return;
    keepCardVisible(viewport, selectedCard);
  }, [selectedIndex]);
  return { selectedCardRef, viewportRef };
}

// Size whole columns to the strip, including the gap, so the last visible tab stays intact.
const COMPACT_TRACK =
  "grid grid-flow-col auto-cols-[100%] gap-2 @min-[18rem]:auto-cols-[calc(50%_-_0.25rem)] @min-[36rem]:auto-cols-[calc((100%_-_1rem)/3)] @min-[48rem]:auto-cols-[calc(25%_-_0.375rem)]";

/** One card per slide; only the strip scrolls to keep the focused or selected card in view. */
export function SlideStrip(props: SlideStripProps): JSX.Element {
  const t = useTranslations("siteSlides");
  const { selectedCardRef, viewportRef } = useSelectedCardInView(props.selectedIndex);
  return (
    <div
      ref={viewportRef}
      role="group"
      onFocus={(event) => {
        if (event.target instanceof HTMLButtonElement && event.target.matches(":focus-visible")) {
          keepCardVisible(event.currentTarget, event.target, true);
        }
      }}
      aria-label={t("carousel.groupAria")}
      data-testid="slide-strip"
      className="@container min-w-0 snap-x snap-mandatory overflow-x-auto pb-1 motion-safe:scroll-smooth print:hidden"
    >
      <div className={props.compact ? COMPACT_TRACK : "flex items-stretch gap-2"}>
        {props.slides.map((slide, index) => (
          <SlideCard
            key={slide.key}
            {...props}
            slide={slide}
            index={index}
            selectedCardRef={selectedCardRef}
          />
        ))}
      </div>
    </div>
  );
}
