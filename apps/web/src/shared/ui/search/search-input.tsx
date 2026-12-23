"use client";

import { Input } from "@weeklyreport/ui/components/ui/forms/controls";
import { type JSX, type RefObject, useId, useRef } from "react";

import { useAppLocale, useTranslations } from "../../../i18n/provider";
import { type SearchController, useSearchController } from "./search-input-controller";
import { searchOptionId, type SearchScope, searchScopeLabel } from "./search-input-utils";
import { SearchResultsDropdown } from "./search-results-dropdown";

interface SearchInputProps {
  readonly scope: SearchScope;
  readonly placeholder?: string;
  readonly className?: string;
}

interface SearchComboboxProps {
  readonly inputRef: RefObject<HTMLInputElement | null>;
  readonly inputId: string;
  readonly resultsId: string;
  readonly activeOptionId: string | undefined;
  readonly expanded: boolean;
  readonly value: string;
  readonly placeholder: string;
  readonly onOpen: () => void;
  readonly onBlur: (event: React.FocusEvent<HTMLInputElement>) => void;
  readonly onValueChange: (next: string) => void;
  readonly onKeyDown: (event: React.KeyboardEvent<HTMLInputElement>) => void;
}

function SearchCombobox({ inputRef, ...box }: SearchComboboxProps) {
  return (
    <Input
      ref={inputRef}
      id={box.inputId}
      name="search"
      type="search"
      role="combobox"
      aria-expanded={box.expanded}
      aria-controls={box.expanded ? box.resultsId : undefined}
      aria-activedescendant={box.activeOptionId}
      aria-autocomplete="list"
      autoComplete="off"
      value={box.value}
      placeholder={box.placeholder}
      onFocus={box.onOpen}
      onBlur={box.onBlur}
      onChange={(e) => {
        box.onValueChange(e.target.value);
        box.onOpen();
      }}
      onKeyDown={box.onKeyDown}
    />
  );
}

function useSearchFieldIds() {
  const reactId = useId().replaceAll(":", "");
  return {
    inputId: `${reactId}-search-input`,
    resultsId: `${reactId}-search-results`,
  };
}

// The container owns `containerRef`; the presentational parts never see it, so
// nothing reads a ref during render.
type SearchViewState = Omit<SearchController, "containerRef">;

interface SearchFieldProps {
  readonly inputRef: RefObject<HTMLInputElement | null>;
  readonly inputId: string;
  readonly resultsId: string;
  readonly expanded: boolean;
  readonly placeholder: string;
  readonly label: string;
  readonly search: SearchViewState;
}

function activeOptionId(
  { hits, activeIndex }: SearchViewState,
  resultsId: string,
): string | undefined {
  return hits[activeIndex] ? searchOptionId(resultsId, activeIndex) : undefined;
}

function SearchField({ inputRef, label, search, ...field }: SearchFieldProps) {
  const { inputId, resultsId, expanded, placeholder } = field;
  const { q, setQ, setOpen, handleKeyDown, handleBlur } = search;

  return (
    <>
      <label className="sr-only" htmlFor={inputId}>
        {label}
      </label>
      <SearchCombobox
        inputRef={inputRef}
        inputId={inputId}
        resultsId={resultsId}
        activeOptionId={expanded ? activeOptionId(search, resultsId) : undefined}
        expanded={expanded}
        value={q}
        placeholder={placeholder}
        onOpen={() => {
          setOpen(true);
        }}
        onBlur={handleBlur}
        onValueChange={setQ}
        onKeyDown={handleKeyDown}
      />
    </>
  );
}

function SearchResults({
  resultsId,
  search,
  onRetry,
}: {
  readonly resultsId: string;
  readonly search: SearchViewState;
  readonly onRetry: () => void;
}) {
  return (
    <SearchResultsDropdown
      resultsId={resultsId}
      hits={search.hits}
      omissions={search.omissions}
      activeIndex={search.activeIndex}
      isError={search.isError}
      isFetching={search.isFetching}
      onRetry={onRetry}
      isViewer={search.isViewer}
      onHoverHit={search.setActiveIndex}
      onSelectHit={search.navigateTo}
    />
  );
}

export function SearchInput({ scope, placeholder, className }: SearchInputProps): JSX.Element {
  const t = useTranslations("site");
  const locale = useAppLocale();
  const inputRef = useRef<HTMLInputElement>(null);
  const { inputId, resultsId } = useSearchFieldIds();
  const { containerRef, ...search } = useSearchController(scope);
  const showResults = search.open && search.enabled;

  const handleRetry = () => {
    inputRef.current?.focus();
    search.retry();
  };

  return (
    <div ref={containerRef} className={`relative ${className ?? ""}`}>
      <SearchField
        inputRef={inputRef}
        inputId={inputId}
        resultsId={resultsId}
        expanded={showResults}
        placeholder={placeholder ?? t("search.placeholder")}
        label={searchScopeLabel(scope, locale)}
        search={search}
      />
      {showResults && <SearchResults resultsId={resultsId} search={search} onRetry={handleRetry} />}
    </div>
  );
}
