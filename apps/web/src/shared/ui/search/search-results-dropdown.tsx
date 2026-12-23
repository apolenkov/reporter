import type { RecordOmissionSummary, SearchHit } from "@weeklyreport/shared";
import { Badge } from "@weeklyreport/ui/components/ui/badge";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { type JSX, type ReactNode, useEffect } from "react";

import { useAppLocale, useTranslations } from "../../../i18n/provider";
import { formatDateWithYear } from "../../lib/format/format-date";
import { searchOmissionNote } from "../../lib/format/record-omission-text";
import { renderSnippet, searchOptionId, searchTypeBadge, targetUrlFor } from "./search-input-utils";

export interface SearchResultsDropdownProps {
  readonly resultsId: string;
  readonly hits: readonly SearchHit[];
  readonly omissions?: RecordOmissionSummary | undefined;
  readonly activeIndex: number;
  readonly isError: boolean;
  readonly isFetching: boolean;
  readonly isViewer: boolean;
  readonly onRetry: () => void;
  readonly onHoverHit: (idx: number) => void;
  readonly onSelectHit: (url: string) => void;
}

// Non-hit states (searching / failed / empty) share one polite live row.
function StatusRow({
  children,
  loading = false,
  actionLabel,
  onAction,
}: {
  readonly children: ReactNode;
  readonly loading?: boolean;
  readonly actionLabel?: string;
  readonly onAction?: () => void;
}) {
  const t = useTranslations("site");
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy={loading ? "true" : undefined}
      aria-label={loading ? t("search.searchingAria") : undefined}
      className="px-3 py-2 text-sm text-[var(--color-muted-foreground)]"
    >
      <span>{children}</span>
      {actionLabel && onAction ? (
        <Button
          variant="bare"
          type="button"
          className="ml-2 font-semibold underline underline-offset-2 focus-visible:ring-2 focus-visible:ring-[var(--color-brand-accent)] focus-visible:outline-none"
          onClick={onAction}
        >
          {actionLabel}
        </Button>
      ) : null}
    </div>
  );
}

// Type badge on the left, created date on the right.
function SearchHitMetaRow({ hit }: { readonly hit: SearchHit }) {
  const locale = useAppLocale();
  return (
    <div className="flex items-center justify-between gap-2">
      <Badge
        tone="plain"
        className="border border-[var(--color-border)] px-2 uppercase tracking-wide"
      >
        {searchTypeBadge(hit.type, locale).label}
      </Badge>
      <span className="text-xs text-[var(--color-muted-foreground)]">
        {formatDateWithYear(new Date(hit.createdAt), locale)}
      </span>
    </div>
  );
}

function SearchHitContent({ hit }: { readonly hit: SearchHit }) {
  return (
    <>
      <SearchHitMetaRow hit={hit} />
      <div className="truncate text-sm font-semibold text-[var(--color-foreground)]">
        {hit.title}
      </div>
      <div className="line-clamp-2 text-compact text-[var(--color-muted-foreground)]">
        {renderSnippet(hit.snippet)}
      </div>
    </>
  );
}

function SearchHitOption({
  hit,
  optionId,
  index,
  isActive,
  isViewer,
  onHoverHit,
  onSelectHit,
}: {
  readonly hit: SearchHit;
  readonly optionId: string;
  readonly index: number;
  readonly isActive: boolean;
  readonly isViewer: boolean;
  readonly onHoverHit: (idx: number) => void;
  readonly onSelectHit: (url: string) => void;
}) {
  const t = useTranslations("site");
  const target = targetUrlFor(hit, isViewer);
  if (target.kind === "unavailable") {
    return (
      <Button
        id={optionId}
        variant="bare"
        type="button"
        role="option"
        aria-selected={false}
        disabled
        className="flex w-full flex-col gap-1 border-b border-[var(--color-border)] px-3 py-2 text-left last:border-b-0"
      >
        <SearchHitContent hit={hit} />
        <span className="text-compact text-[var(--color-muted-foreground)]">
          {t("search.destinationUnavailable")}
        </span>
      </Button>
    );
  }
  return (
    <Button
      id={optionId}
      variant="bare"
      type="button"
      role="option"
      aria-selected={isActive}
      // The combobox owns the keyboard: Tab leaves the whole popup instead of
      // walking its options, so the input stays the only stop.
      tabIndex={-1}
      onMouseDown={(event) => {
        event.preventDefault();
      }}
      onMouseEnter={() => {
        onHoverHit(index);
      }}
      onClick={() => {
        onSelectHit(target.url);
      }}
      className={`flex w-full flex-col gap-1 border-b border-[var(--color-border)] px-3 py-2 text-left transition-colors last:border-b-0 ${
        isActive
          ? "bg-[var(--color-success)]"
          : "bg-[var(--color-card)] hover:bg-[var(--color-success)]"
      }`}
    >
      <SearchHitContent hit={hit} />
    </Button>
  );
}

// The combobox keeps focus (aria-activedescendant), so the popup reveals its own
// active option; "nearest" leaves hover and already-visible options still.
function useRevealActiveOption(resultsId: string, activeIndex: number): void {
  useEffect(() => {
    document
      .getElementById(searchOptionId(resultsId, activeIndex))
      ?.scrollIntoView({ block: "nearest" });
  }, [resultsId, activeIndex]);
}

export function SearchResultsDropdown({
  resultsId,
  hits,
  omissions,
  activeIndex,
  isError,
  isFetching,
  isViewer,
  onRetry,
  onHoverHit,
  onSelectHit,
}: SearchResultsDropdownProps): JSX.Element {
  const t = useTranslations("site");
  const locale = useAppLocale();
  const showEmpty = !isError && !isFetching && hits.length === 0;
  // Said beside the results, zero hits included, once a search has answered.
  const omissionNote =
    omissions && !isError && !isFetching ? searchOmissionNote(omissions, locale) : null;
  useRevealActiveOption(resultsId, activeIndex);

  return (
    <div
      tabIndex={-1}
      className="absolute z-[var(--layer-popover)] mt-1 max-h-105 w-full overflow-y-auto rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-popover)] shadow-lg animate-layer-in origin-top"
    >
      {isFetching && <StatusRow loading>{t("search.searching")}</StatusRow>}

      {isError && (
        <StatusRow actionLabel={t("errors.tryAgain")} onAction={onRetry}>
          {t("search.failed")}
        </StatusRow>
      )}

      {showEmpty && (
        <StatusRow>
          <span>{t("search.noResults")}</span>
          <span className="ml-1">{t("search.tryDifferent")}</span>
        </StatusRow>
      )}

      <div id={resultsId} role="listbox" aria-label={t("search.resultsAria")}>
        {hits.map((hit, idx) => (
          <SearchHitOption
            key={`${hit.type}-${hit.id}`}
            hit={hit}
            optionId={searchOptionId(resultsId, idx)}
            index={idx}
            isActive={idx === activeIndex}
            isViewer={isViewer}
            onHoverHit={onHoverHit}
            onSelectHit={onSelectHit}
          />
        ))}
      </div>

      {omissionNote && (
        <p
          role="note"
          aria-label={t("search.omissionsAria")}
          className="border-t border-[var(--color-border)] bg-[var(--color-muted)] px-3 py-2 text-compact text-[var(--color-muted-foreground)]"
        >
          {omissionNote}
        </p>
      )}
    </div>
  );
}
