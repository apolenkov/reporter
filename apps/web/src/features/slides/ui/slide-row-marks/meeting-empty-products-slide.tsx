"use client";

import { trafficLightToCanonical } from "@weeklyreport/shared";
import type { JSX } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { statusLabel } from "../../../../shared/lib/status/status-presentation";
import type { MeetingProduct } from "../../model/product-scope/meeting-slide-products";
import { SLIDE_ARTICLE_LAYOUT_KEY } from "../slide-layout/slide-layout";

function NoRecordsRow({ product }: { readonly product: MeetingProduct }): JSX.Element {
  const locale = useAppLocale();
  const status = statusLabel(trafficLightToCanonical(product.status), "screen", locale);
  return (
    <li
      data-testid="no-records-product"
      className="flex flex-wrap items-baseline gap-x-[0.667em] gap-y-[0.222em] border-b border-[var(--color-border)] py-[0.556em]"
    >
      <span className="min-w-0 font-semibold break-words">
        – {product.title}
        {product.owner === null ? null : (
          <span className="font-normal text-[var(--color-muted-foreground)]"> {product.owner}</span>
        )}
      </span>
      <span className="text-[var(--color-muted-foreground)]">{status}</span>
    </li>
  );
}

interface MeetingEmptyProductsSlideProps {
  readonly products: readonly MeetingProduct[];
}

/** One closing slide for the products that have no records in the period. */
export function MeetingEmptyProductsSlide({
  products,
}: MeetingEmptyProductsSlideProps): JSX.Element {
  const t = useTranslations("siteSlides");
  return (
    <div className="@container flex min-w-0 flex-1 flex-col">
      <article
        data-testid="meeting-slide"
        data-layout-key={SLIDE_ARTICLE_LAYOUT_KEY}
        data-layout-stability="position-width"
        aria-label={t("meeting.noRecordsTitle")}
        className="flex flex-1 flex-col p-[1em_0.778em_0.556em] text-lg leading-[1.3] text-[var(--color-foreground)] @5xl:min-h-[52.7778cqw] @5xl:px-[1.556em] @5xl:text-scene"
      >
        <header className="flex flex-col gap-[0.444em] border-b border-[var(--color-border)] pb-[0.667em] @5xl:flex-row @5xl:items-baseline @5xl:justify-between">
          <h2 className="min-w-0 text-scene-title-stacked font-bold break-words @5xl:text-scene-title">
            {t("meeting.noRecordsTitle")}
          </h2>
          <p className="shrink-0 text-scene-count font-semibold">
            {t("readiness.countProduct", { count: products.length })}
          </p>
        </header>
        <ul className="pt-[0.333em]">
          {products.map((product) => (
            <NoRecordsRow key={product.key} product={product} />
          ))}
        </ul>
      </article>
    </div>
  );
}
