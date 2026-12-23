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

function SearchCombobox({
  inputRef,
  inputId,
  resultsId,
  activeOptionId,
  expanded,
  value,
  placeholder,
  onOpen,
  onBlur,
  onValueChange,
  onKeyDown,
}: SearchComboboxProps) {
  return (
    <Input
      ref={inputRef}
      id={inputId}
      name="search"
      type="search"
      role="combobox"
      aria-expanded={expanded}
      aria-controls={expanded ? resultsId : undefined}
      aria-activedescendant={activeOptionId}
      aria-autocomplete="list"
      autoComplete="off"
      value={value}
      placeholder={placeholder}
      onFocus={onOpen}
      onBlur={onBlur}
      onChange={(e) => {
        onValueChange(e.target.value);
        onOpen();
      }}
      onKeyDown={onKeyDown}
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

function SearchField({
  inputRef,
  inputId,
  resultsId,
  expanded,
  placeholder,
  label,
  search,
}: SearchFieldProps) {
  const { q, setQ, setOpen, hits, activeIndex, handleKeyDown, handleBlur } = search;

  return (
    <>
      <label className="sr-only" htmlFor={inputId}>
        {label}
      </label>
      <SearchCombobox
        inputRef={inputRef}
        inputId={inputId}
        resultsId={resultsId}
        activeOptionId={
          expanded && hits[activeIndex] ? searchOptionId(resultsId, activeIndex) : undefined
        }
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
  const {
    hits,
    omissions,
    activeIndex,
    isError,
    isFetching,
    isViewer,
    setActiveIndex,
    navigateTo,
  } = search;

  return (
    <SearchResultsDropdown
      resultsId={resultsId}
      hits={hits}
      omissions={omissions}
      activeIndex={activeIndex}
      isError={isError}
      isFetching={isFetching}
      onRetry={onRetry}
      isViewer={isViewer}
      onHoverHit={setActiveIndex}
      onSelectHit={navigateTo}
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
