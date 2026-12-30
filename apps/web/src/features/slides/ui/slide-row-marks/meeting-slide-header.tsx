"use client";

import { trafficLightToCanonical } from "@weeklyreport/shared";
import type { JSX, ReactNode } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import {
  statusLabel,
  statusToneClassName,
} from "../../../../shared/lib/status/status-presentation";
import { StatusGlyph } from "../../../../shared/ui/feedback/slide-status-badge";
import type { MeetingSlide } from "../../model/product-scope/meeting-slide-layout";
import type { MeetingProduct } from "../../model/product-scope/meeting-slide-products";

const strong = (chunks: ReactNode) => <b className="text-[var(--color-foreground)]">{chunks}</b>;
const alarm = (chunks: ReactNode) => <b className="text-[var(--color-destructive)]">{chunks}</b>;

function StatusPill({ status }: { readonly status: MeetingProduct["status"] }) {
  const locale = useAppLocale();
  const canonical = trafficLightToCanonical(status);
  return (
    <span
      data-testid="slide-status-badge"
      className={`inline-flex shrink-0 items-center gap-[0.4em] rounded-full border px-[0.7em] py-[0.25em] text-scene-heading font-semibold ${statusToneClassName(canonical)}`}
    >
      <StatusGlyph status={canonical} className="size-[1em]" />
      {statusLabel(canonical, "worstPill", locale)}
    </span>
  );
}

// The counts cover the whole product, so every slide of it repeats them.
function Counts({ counters }: { readonly counters: MeetingProduct["counters"] }) {
  const t = useTranslations("siteSlides");
  const { current, risks, blockers } = counters;
  return (
    <p
      data-testid="slide-counts"
      className="text-[var(--color-muted-foreground)] @5xl:ml-auto @5xl:text-right @5xl:text-scene-count"
    >
      {t.rich("meeting.currentCount", { count: current, num: strong })}
      {" · "}
      {t.rich("meeting.riskCount", { count: risks, num: strong })}
      {blockers === 0 ? null : t.rich("meeting.blockerCount", { count: blockers, num: alarm })}
    </p>
  );
}

export function MeetingSlideHeader({ slide }: { readonly slide: MeetingSlide }): JSX.Element {
  const t = useTranslations("siteSlides");
  const { product, part, partTotal } = slide;
  return (
    <header className="flex flex-col items-start gap-[0.444em] border-b border-[var(--color-border)] pb-[0.444em] @5xl:flex-row @5xl:items-center @5xl:gap-[0.889em]">
      <div className="flex max-w-full flex-col items-start gap-1">
        <StatusPill status={product.status} />
        {product.statusScope ? (
          <span className="text-sm text-[var(--color-muted-foreground)]">
            {t(`meeting.${product.statusScope}`)}
          </span>
        ) : null}
      </div>
      {/* The line estimate assumes this width for the title, in scene units. */}
      <h2 className="max-w-full min-w-0 text-scene-title-stacked max-md:text-lg leading-[1.2] font-bold break-words @5xl:max-w-[18.24em] @5xl:text-scene-title">
        {product.title}
        {product.owner === null ? null : (
          <span className="font-normal text-[var(--color-muted-foreground)]"> {product.owner}</span>
        )}
      </h2>
      {partTotal > 1 ? (
        <span className="shrink-0 text-scene-count text-[var(--color-muted-foreground)]">
          {t("meeting.part", { part, total: partTotal })}
        </span>
      ) : null}
      <Counts counters={product.counters} />
    </header>
  );
}
