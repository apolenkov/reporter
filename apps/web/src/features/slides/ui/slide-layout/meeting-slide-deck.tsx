"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import { type JSX, type ReactNode, type RefObject, useEffect, useRef, useState } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { useFullscreen } from "../../../../shared/hooks/browser/use-fullscreen";
import { usePrinting } from "../../../../shared/hooks/browser/use-printing";
import type { SlideAddress } from "../../../../shared/ui/report-shell/segmented-toggle/use-report-shell-url-state";
import { type MeetingSlide, slideHeading } from "../../model/product-scope/meeting-slide-layout";
import type { MeetingProduct } from "../../model/product-scope/meeting-slide-products";
import { SlideEmptyState } from "../slide-article-grid/slide-empty-state";
import { SlideFullscreenButton } from "../slide-article-grid/slide-fullscreen-button";
import { MeetingSlideView } from "../slide-row-marks/meeting-slide";
import { SlidePaper } from "../slide-row-marks/slide-paper";
import { SlideShowBar } from "../slide-row-marks/slide-show-bar";
import { SlideStrip } from "../slide-strip";
import { useDeckNavigation } from "./use-deck-navigation";

interface MeetingSlideDeckProps {
  readonly lead?: boolean;
  readonly pageKeys?: boolean;
  readonly slide?: SlideAddress | undefined;
  readonly slides: readonly MeetingSlide[];
  readonly selectedKey: string | null;
  readonly onSelect: (key: string) => void;
  // A host that shows the full-screen button in its own toolbar passes these four.
  readonly deckRef?: RefObject<HTMLDivElement | null> | undefined;
  readonly fullscreenToggleRef?: RefObject<HTMLButtonElement | null> | undefined;
  readonly isFullscreen?: boolean | undefined;
  readonly onToggle?: (() => void) | undefined;
  // Dialogs: inside the deck, so they stay visible in the show.
  readonly children?: ReactNode;
}

function useDeckFullscreen(props: MeetingSlideDeckProps) {
  const ownRootRef = useRef<HTMLDivElement>(null);
  const ownToggleRef = useRef<HTMLButtonElement>(null);
  const rootRef = props.deckRef ?? ownRootRef;
  const toggleRef = props.fullscreenToggleRef ?? ownToggleRef;
  const hosted = props.isFullscreen !== undefined && props.onToggle !== undefined;
  const own = useFullscreen(rootRef, { focusOnExitRef: toggleRef, enabled: !hosted });
  const isFullscreen = props.isFullscreen ?? own.isFullscreen;
  const toggle = props.onToggle ?? own.toggle;
  return { rootRef, toggleRef, hosted, isFullscreen, toggle };
}

// The show takes the focus, so the arrows page it at once; leaving gives it back
// to the button, which the deck may have to render again first.
function useShowFocus({
  isFullscreen,
  rootRef,
  toggleRef,
}: ReturnType<typeof useDeckFullscreen>): void {
  const wasShowing = useRef(false);
  useEffect(() => {
    if (isFullscreen) rootRef.current?.focus();
    else if (wasShowing.current) toggleRef.current?.focus();
    wasShowing.current = isFullscreen;
  }, [isFullscreen, rootRef, toggleRef]);
}

// In the show the scene is as wide as the screen allows with the bar below it.
const SHOW_CLASS = {
  root: "flex h-screen flex-col bg-[var(--color-card)] focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-[var(--color-primary)] forced-colors:focus-visible:-outline-offset-4! print:block print:h-auto",
  surface: "flex min-h-0 flex-1 flex-col overflow-y-auto print:hidden",
  scene: "mx-auto flex w-full flex-1 flex-col lg:w-[min(100%,calc((100dvh-3.125rem)*1.8947))]",
} as const;

const PAGE_CLASS = {
  root: "min-w-0 max-w-full space-y-3 focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] focus-visible:outline-none",
  surface:
    "rounded-[var(--radius)] border border-[var(--card-surface-border)] bg-[var(--color-card)] print:hidden",
  scene: "flex flex-col",
} as const;

// One region for the page and the show, so a change of slide is read out once.
function SlideAnnouncer({
  slide,
  index,
  total,
}: {
  readonly slide: MeetingSlide | undefined;
  readonly index: number;
  readonly total: number;
}) {
  const t = useTranslations("siteSlides");
  return (
    <p aria-live="polite" data-testid="slide-announcer" className="sr-only print:hidden">
      {slide === undefined
        ? null
        : `${t("meeting.slideNumber", { current: index + 1, total })}. ${slideHeading(
            slide,
            t("meeting.noRecordsTitle"),
          )}`}
    </p>
  );
}

// Paper takes each product once, however many slides it spans.
function deckProducts(slides: readonly MeetingSlide[]): readonly MeetingProduct[] {
  const products = new Map<string, MeetingProduct>();
  for (const slide of slides) {
    for (const product of slide.noRecords ?? [slide.product]) products.set(product.key, product);
  }
  return [...products.values()];
}

function DeckPaper({ slides }: { readonly slides: readonly MeetingSlide[] }) {
  if (!usePrinting()) return null;
  return <SlidePaper products={deckProducts(slides)} />;
}

interface DeckPartProps {
  readonly slides: readonly MeetingSlide[];
  readonly slide: MeetingSlide | undefined;
  readonly index: number;
  readonly go: (index: number) => void;
  readonly fullscreen: ReturnType<typeof useDeckFullscreen>;
}

interface DeckTopProps extends DeckPartProps {
  readonly lead: boolean;
  readonly toggle: ReactNode;
}

function LeadDeckTop({
  part,
  button,
}: {
  readonly part: DeckTopProps;
  readonly button: ReactNode;
}) {
  const { slides, slide, index, go, toggle } = part;
  if (slides.length === 0) return null;
  return (
    <div className="flex min-w-0 flex-wrap items-center justify-end gap-2 print:hidden">
      {slide && slides.length > 1 ? (
        <div className="min-w-0 flex-1 basis-52">
          <SlideStrip compact slides={slides} selectedIndex={index} onSelect={go} />
        </div>
      ) : null}
      {toggle}
      {button}
    </div>
  );
}

function DeckTop(props: DeckTopProps) {
  const { slides, slide, index, go, fullscreen } = props;
  if (fullscreen.isFullscreen) return null;
  const button = (
    <SlideFullscreenButton
      isFullscreen={false}
      onToggle={fullscreen.toggle}
      buttonRef={fullscreen.toggleRef}
    />
  );
  if (props.lead) return <LeadDeckTop part={props} button={button} />;
  return (
    <>
      {fullscreen.hosted ? null : <div className="flex justify-end print:hidden">{button}</div>}
      {slide === undefined ? null : (
        <SlideStrip slides={slides} selectedIndex={index} onSelect={go} />
      )}
    </>
  );
}

function DeckBar({ slides, slide, index, go, fullscreen }: DeckPartProps) {
  if (slide === undefined || !fullscreen.isFullscreen) return null;
  return <SlideShowBar index={index} total={slides.length} onGo={go} onExit={fullscreen.toggle} />;
}

function DeckScene({
  weekly,
  slide,
  look,
  surfaceRef,
}: {
  readonly slide: MeetingSlide | undefined;
  readonly weekly: boolean;
  readonly look: typeof SHOW_CLASS | typeof PAGE_CLASS;
  readonly surfaceRef: RefObject<HTMLDivElement | null>;
}) {
  const t = useTranslations("siteSlides");
  return (
    <>
      {slide === undefined ? (
        <SlideEmptyState title={t("empty.noSlidesTitle")} message={t("empty.noSlidesMessage")} />
      ) : null}
      <div ref={surfaceRef} hidden={slide === undefined} className={look.surface}>
        <div className={look.scene}>
          {slide === undefined ? null : (
            <MeetingSlideView key={slide.key} slide={slide} weekly={weekly} />
          )}
        </div>
      </div>
    </>
  );
}

function ReadingScene({ slides }: Pick<MeetingSlideDeckProps, "slides">) {
  return (
    <div className="space-y-4 print:hidden">
      {slides.map((slide) => (
        <div key={slide.key} className={PAGE_CLASS.surface}>
          <MeetingSlideView slide={slide} weekly />
        </div>
      ))}
    </div>
  );
}

function useReadingMode(props: MeetingSlideDeckProps, fullscreen: boolean) {
  const t = useTranslations("leadHeader");
  const [reading, setReading] = useState(false);
  if (!props.lead || fullscreen || props.slides.length < 2) {
    return { continuous: false, toggle: null };
  }
  const toggle = (
    <Button
      type="button"
      variant="bare"
      aria-expanded={reading}
      className="rounded-[var(--radius)] border px-3 py-2 text-sm min-h-11 print:hidden"
      onClick={() => {
        setReading(!reading);
      }}
    >
      {t(reading ? "toolbar.collapseAll" : "toolbar.expandAll")}
    </Button>
  );
  return { continuous: reading, toggle };
}

function useDeckView(props: MeetingSlideDeckProps) {
  const fullscreen = useDeckFullscreen(props);
  const { rootRef } = fullscreen;
  const surfaceRef = useRef<HTMLDivElement>(null);
  const { continuous, toggle } = useReadingMode(props, fullscreen.isFullscreen);
  const { index, go } = useDeckNavigation({
    ...props,
    rootRef,
    surfaceRef,
    continuous,
  });
  useShowFocus(fullscreen);
  const { slides } = props;
  const part: DeckPartProps = { slides, slide: slides[index], index, go, fullscreen };
  const look = fullscreen.isFullscreen ? SHOW_CLASS : PAGE_CLASS;
  const top = { ...part, lead: !!props.lead, toggle, slide: continuous ? undefined : part.slide };
  const scene = {
    weekly: !!props.lead && !fullscreen.isFullscreen,
    slide: part.slide,
    look,
    surfaceRef,
  };
  return { part, rootRef, continuous, top, scene };
}

export function MeetingSlideDeck(props: MeetingSlideDeckProps): JSX.Element {
  const t = useTranslations("siteSlides");
  const { part, rootRef, continuous, top, scene } = useDeckView(props);
  return (
    <div
      ref={rootRef}
      role="group"
      tabIndex={0}
      aria-label={continuous ? t("carousel.continuous") : t("carousel.deckAria")}
      data-testid="slides-deck"
      data-slide-count={part.slides.length}
      data-layout-key="status-slide-deck"
      data-layout-stability="position-width"
      className={scene.look.root}
    >
      <DeckTop {...top} />
      {continuous ? <ReadingScene slides={part.slides} /> : <DeckScene {...scene} />}
      <DeckBar {...part} />
      {continuous ? null : (
        <SlideAnnouncer slide={part.slide} index={part.index} total={part.slides.length} />
      )}
      <DeckPaper slides={part.slides} />
      {props.children}
    </div>
  );
}
