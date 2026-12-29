"use client";

import type { JSX } from "react";

import { type AppTranslator, useAppLocale, useTranslations } from "../../../../../../i18n/provider";
import { stageDisplayList } from "../../../../../../shared/lib/format/stage/stage-label";
import type { CarriedSummaryItem, CarryOutcome } from "../guided-weekly-flow/guided-weekly-model";

function outcomeLabel(
  outcome: CarryOutcome,
  t: AppTranslator<"guided">,
  tc: AppTranslator<"common">,
): string {
  switch (outcome) {
    case "current":
      return t("carry.inThisWeek");
    case "next":
      return t("carry.inNextWeek");
    case "pause":
      return t("carry.inPause");
    case "done":
      return tc("progress.done");
    case "wont_do":
      return tc("progress.wontDo");
  }
}

function CarriedItemRow({ item }: { readonly item: CarriedSummaryItem }): JSX.Element {
  const t = useTranslations("guided");
  const tc = useTranslations("common");
  const locale = useAppLocale();
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-sm)] border border-[var(--color-border-subtle)] bg-[var(--color-card)] px-3 py-2 text-sm max-md:flex-col max-md:items-start">
      <div className="min-w-0 flex-1 max-md:w-full max-md:flex-none">
        <p className="break-words font-medium text-[var(--color-foreground)]">{item.text}</p>
        <p className="text-xs text-[var(--color-muted-foreground)]">
          {item.unitName}
          {item.stageNames.length > 0 ? ` · ${stageDisplayList(item.stageNames, locale)}` : ""}
        </p>
      </div>
      <span className="shrink-0 rounded-[var(--radius-pill)] border border-[var(--color-border)] bg-[var(--color-surface-muted)] px-2.5 py-0.5 text-xs font-semibold text-[var(--color-foreground)] max-md:max-w-full">
        {outcomeLabel(item.outcome, t, tc)}
      </span>
    </li>
  );
}

export function CarriedItemsList({
  items,
}: {
  readonly items: readonly CarriedSummaryItem[];
}): JSX.Element | null {
  const t = useTranslations("guided");
  if (items.length === 0) return null;
  return (
    <div
      tabIndex={-1}
      data-testid="guided-carried-summary"
      className="border-t border-[var(--color-border-subtle)] px-4 py-3"
    >
      <h3 className="text-sm font-semibold text-foreground">
        {t("carry.carriedTitle", { count: items.length })}
      </h3>
      <ul aria-label={t("carry.carriedListLabel")} className="mt-2 space-y-2">
        {items.map((item) => (
          <CarriedItemRow key={item.stableId} item={item} />
        ))}
      </ul>
    </div>
  );
}
