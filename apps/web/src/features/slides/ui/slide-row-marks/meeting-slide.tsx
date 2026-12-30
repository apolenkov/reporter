"use client";

import type { JSX } from "react";

import type { MeetingSlide } from "../../model/product-scope/meeting-slide-layout";
import { SLIDE_ARTICLE_LAYOUT_KEY } from "../slide-layout/slide-layout";
import { MeetingEmptyProductsSlide } from "./meeting-empty-products-slide";
import { MeetingSlideColumns } from "./meeting-slide-columns";
import { MeetingSlideHeader } from "./meeting-slide-header";

interface MeetingSlideViewProps {
  readonly slide: MeetingSlide;
  readonly weekly?: boolean;
}

// One unit of the scene is 1/1440 of the slide width: the root text is 18 units
// and every other size is in em. Narrower than the scene, the slide is a page.
export function MeetingSlideView({ slide, weekly = false }: MeetingSlideViewProps): JSX.Element {
  if (slide.noRecords !== undefined) {
    return <MeetingEmptyProductsSlide products={slide.noRecords} />;
  }
  return (
    <div className="@container flex min-w-0 flex-1 flex-col">
      <article
        data-testid="meeting-slide"
        data-layout-key={SLIDE_ARTICLE_LAYOUT_KEY}
        data-layout-stability="position-width"
        aria-label={slide.product.title}
        className={
          weekly
            ? "flex flex-col p-4 text-base leading-normal max-md:p-3"
            : "flex flex-1 flex-col max-md:p-2 max-md:text-base p-[1em_0.778em_0.556em] text-lg leading-[1.3] text-[var(--color-foreground)] @5xl:min-h-[52.7778cqw] @5xl:px-[1.556em] @5xl:text-scene"
        }
      >
        <MeetingSlideHeader slide={slide} />
        <MeetingSlideColumns
          columns={slide.columns}
          weekly={weekly}
          pending={slide.product.counters.current + slide.product.counters.risks > 0}
        />
      </article>
    </div>
  );
}
