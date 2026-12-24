"use client";

import type { JSX, RefObject } from "react";

import { type AppTranslator, useAppLocale, useTranslations } from "../../../../../../i18n/provider";
import { stageDisplayList } from "../../../../../../shared/lib/format/stage/stage-label";
import type { CarriedSummaryItem } from "../guided-weekly-flow/guided-weekly-model";

function carriedDestinationLabel(
  destination: CarriedSummaryItem["destination"],
  t: AppTranslator<"guided">,
): string {
  if (destination === "current") return t("carry.inThisWeek");
  if (destination === "next") return t("carry.inNextWeek");
  return t("carry.inPause");
}

function CarriedItemRow({ item }: { readonly item: CarriedSummaryItem }): JSX.Element {
  const t = useTranslations("guided");
  const locale = useAppLocale();
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-sm)] border border-[var(--color-border-subtle)] bg-[var(--color-card)] px-3 py-2 text-sm">
      <div className="min-w-0 flex-1">
        <p className="break-words font-medium text-[var(--color-foreground)]">{item.text}</p>
        <p className="text-xs text-[var(--color-muted-foreground)]">
          {item.unitName}
          {item.stageNames.length > 0 ? ` · ${stageDisplayList(item.stageNames, locale)}` : ""}
        </p>
      </div>
      <span className="shrink-0 rounded-[var(--radius-pill)] border border-[var(--color-border)] bg-[var(--color-surface-muted)] px-2.5 py-0.5 text-xs font-semibold text-[var(--color-foreground)]">
        {carriedDestinationLabel(item.destination, t)}
      </span>
    </li>
  );
}

export function CarriedItemsList({
  items,
  summaryRef,
}: {
  readonly summaryRef: RefObject<HTMLDivElement | null>;
  readonly items: readonly CarriedSummaryItem[];
}): JSX.Element | null {
  const t = useTranslations("guided");
  if (items.length === 0) return null;
  return (
    <div
      ref={summaryRef}
      tabIndex={-1}
      data-testid="guided-carried-summary"
      className="border-t border-[var(--color-border)] bg-[var(--color-surface-muted)]/70 px-4 py-3"
    >
      <h3 className="text-xs font-bold uppercase tracking-[0.06em] text-[var(--color-muted-foreground)]">
        {t("carry.carriedTitle", { count: items.length })}
      </h3>
      <ul aria-label={t("carry.carriedListLabel")} className="mt-2 space-y-2">
        {items.map((item) => (
          <CarriedItemRow key={`${item.stableId}:${item.destination}`} item={item} />
        ))}
      </ul>
    </div>
  );
}
