export const HOT_HEADER_CLASS = "flex min-h-12 flex-wrap items-center gap-x-3 pt-1 max-sm:pb-1.5";
export const HOT_TITLE_CLASS = "text-lg font-semibold text-[var(--color-foreground)]";
/* Stacked in a narrow card: status, name, the reason on its own line, then the rest. */
export const HOT_ROW_CLASS =
  "flex min-w-0 flex-wrap items-center gap-x-3 gap-y-0.5 border-t border-[var(--color-border-subtle)] py-2.5 text-[var(--color-foreground)] @[52rem]:grid @[52rem]:min-h-12 @[52rem]:grid-cols-[11rem_14rem_minmax(0,1fr)_auto] @[52rem]:gap-x-4";

// Expanded issues share the compact list vocabulary; the product heading is separate.
export const HOT_EXPANDED_ROW_CLASS =
  "flex min-w-0 flex-wrap items-center gap-x-3 gap-y-0.5 border-t border-[var(--color-border-subtle)] py-0.5 text-[var(--color-foreground)] hover:underline focus-visible:outline-2 focus-visible:outline-[var(--color-ring)] @[40rem]:grid @[40rem]:min-h-11 @[40rem]:items-center @[40rem]:grid-cols-[11rem_minmax(0,1fr)_auto] @[40rem]:gap-3";
