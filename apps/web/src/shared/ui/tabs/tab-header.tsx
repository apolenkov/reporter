"use client";

import { Badge } from "@weeklyreport/ui/components/ui/badge";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { Input, Select } from "@weeklyreport/ui/components/ui/forms/controls";
import { Field } from "@weeklyreport/ui/components/ui/forms/field";
import { Fragment, type JSX, type ReactNode, useId, useState } from "react";

import { useTranslations } from "../../../i18n/provider";

export interface TabHeaderProps {
  readonly title: string;
  readonly description?: string;
  readonly count?: ReactNode;
  readonly search?: ReactNode;
  readonly filters?: ReactNode;
  readonly filtersActiveCount?: number;
  readonly actions?: ReactNode;
  readonly testId?: string;
}

const FILTERS_PANEL_BASE =
  "w-full flex-col gap-3 rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-card)] p-3 sm:w-auto sm:flex-row sm:flex-wrap sm:items-end sm:border-0 sm:bg-transparent sm:p-0";
const FILTERS_PANEL_OPEN = `${FILTERS_PANEL_BASE} flex`;
const FILTERS_PANEL_CLOSED = `${FILTERS_PANEL_BASE} hidden sm:flex`;
const COUNTER_PILL_CLASS = "max-w-full shrink-0 flex-wrap justify-center gap-x-1";
const COUNTER_PART_CLASS = "min-w-0";

/** Joins parts of a tab counter: they wrap between parts first, long parts wrap inside. */
export function TabCountParts({ parts }: { readonly parts: readonly string[] }): JSX.Element {
  return (
    <>
      {parts.map((part, index) => (
        <Fragment key={`${String(index)}-${part}`}>
          {index > 0 ? <span aria-hidden="true">·</span> : null}
          <span className={COUNTER_PART_CLASS}>{part}</span>
        </Fragment>
      ))}
    </>
  );
}

interface HeaderIdentityProps {
  readonly title: string;
  readonly description: string | undefined;
  readonly count: ReactNode | undefined;
  readonly actions: ReactNode | undefined;
}

function HeaderIdentity({ title, description, count, actions }: HeaderIdentityProps): JSX.Element {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-2 sm:flex sm:flex-wrap sm:items-start sm:justify-between sm:gap-x-4">
      <div className="contents sm:flex sm:min-w-0 sm:flex-1 sm:flex-col sm:gap-1">
        <div className="contents sm:flex sm:flex-wrap sm:items-center sm:gap-2">
          <h2 className="section-title col-start-1 row-start-1 min-w-0 break-words hyphens-auto [hyphenate-limit-chars:8_4_4] sm:col-auto sm:row-auto">
            {title}
          </h2>
          {count === undefined || count === null ? null : (
            <Badge
              tone="neutral"
              className={`${COUNTER_PILL_CLASS} col-span-2 row-start-2 justify-self-start sm:col-auto sm:row-auto`}
            >
              {typeof count === "string" || typeof count === "number" ? (
                <span className={COUNTER_PART_CLASS}>{count}</span>
              ) : (
                count
              )}
            </Badge>
          )}
        </div>
        {description ? (
          <p className="col-span-2 row-start-3 max-w-[65ch] text-sm text-[var(--color-muted-foreground)] sm:col-auto sm:row-auto">
            {description}
          </p>
        ) : null}
      </div>
      {actions ? (
        <div className="col-start-2 row-start-1 flex shrink-0 flex-wrap items-center justify-end gap-2 self-start sm:col-auto sm:row-auto">
          {actions}
        </div>
      ) : null}
    </div>
  );
}

interface HeaderFiltersProps {
  readonly search: ReactNode | undefined;
  readonly filters: ReactNode | undefined;
  readonly filtersActiveCount: number;
  readonly testId: string;
}

function HeaderFilters({
  search,
  filters,
  filtersActiveCount,
  testId,
}: HeaderFiltersProps): JSX.Element | null {
  const t = useTranslations("common");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filtersPanelId = useId();
  const hasFilters = filters !== undefined && filters !== null;
  const hasSearch = search !== undefined && search !== null;
  if (!hasFilters && !hasSearch) return null;

  return (
    <div className="flex flex-wrap items-center gap-2 sm:flex-row sm:flex-wrap sm:items-end sm:gap-3">
      {hasSearch ? (
        <div className="min-w-0 grow basis-40 sm:w-auto sm:flex-none">{search}</div>
      ) : null}
      {hasFilters ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="shrink-0 whitespace-nowrap sm:hidden"
          aria-expanded={filtersOpen}
          aria-controls={filtersPanelId}
          onClick={() => {
            setFiltersOpen((open) => !open);
          }}
          data-testid={`${testId}-filters-toggle`}
        >
          {t("filters.toggle", { count: filtersActiveCount })}
        </Button>
      ) : null}
      {hasFilters ? (
        <div
          id={filtersPanelId}
          className={filtersOpen ? FILTERS_PANEL_OPEN : FILTERS_PANEL_CLOSED}
        >
          {filters}
        </div>
      ) : null}
    </div>
  );
}

export function TabHeader({
  title,
  description,
  count,
  search,
  filters,
  filtersActiveCount = 0,
  actions,
  testId,
}: TabHeaderProps): JSX.Element {
  const resolvedTestId = testId ?? `${title.toLowerCase().replaceAll(/\s+/g, "-")}-tab-header`;

  return (
    <header data-testid={resolvedTestId} className="flex flex-col items-stretch gap-3">
      <HeaderIdentity title={title} description={description} count={count} actions={actions} />
      <HeaderFilters
        search={search}
        filters={filters}
        filtersActiveCount={filtersActiveCount}
        testId={resolvedTestId}
      />
    </header>
  );
}

export interface TabPrimaryButtonProps {
  readonly label: string;
  readonly ariaLabel: string;
  readonly onClick: () => void;
  readonly icon?: ReactNode;
  readonly disabled?: boolean;
  readonly testId?: string;
  readonly className?: string | undefined;
}

/** Main header action: compact on a phone while keeping its accessible name. */
export function TabPrimaryButton({
  label,
  ariaLabel,
  onClick,
  icon,
  disabled = false,
  testId,
  className,
}: TabPrimaryButtonProps): JSX.Element {
  return (
    <Button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={ariaLabel}
      data-testid={testId}
      className={className}
    >
      {icon}
      <span className="max-sm:hidden">{label}</span>
    </Button>
  );
}

export interface TabSearchProps {
  readonly value: string;
  readonly onChange: (next: string) => void;
  readonly placeholder?: string;
  readonly testId?: string;
  readonly ariaLabel?: string;
  /** Visible caption above the field; it also serves as the accessible name. */
  readonly label?: string;
  readonly disabled?: boolean;
  readonly maxLength?: number;
}

export function TabSearch({
  value,
  onChange,
  placeholder,
  testId,
  ariaLabel,
  label,
  disabled = false,
  maxLength,
}: TabSearchProps): JSX.Element {
  const t = useTranslations("site");
  const field = (
    <Input
      type="search"
      disabled={disabled}
      value={value}
      onChange={(e) => {
        onChange(e.target.value);
      }}
      placeholder={placeholder ?? t("tabs.searchPlaceholder")}
      data-testid={testId}
      aria-label={label ? undefined : (ariaLabel ?? placeholder ?? t("tabs.searchAria"))}
      maxLength={maxLength}
      className="sm:w-64"
    />
  );
  if (!label) return field;
  return <Field label={label}>{field}</Field>;
}

interface TabFilterOption {
  readonly value: string;
  readonly label: string;
}

export interface TabFilterProps {
  readonly value: string;
  readonly onChange: (next: string) => void;
  readonly options: readonly TabFilterOption[];
  readonly testId?: string;
  readonly ariaLabel?: string;
  /** Visible caption above the selector; it also serves as the accessible name. */
  readonly label?: string;
  readonly ariaDescribedBy?: string | undefined;
  readonly disabled?: boolean | undefined;
}

export function TabFilter({
  value,
  onChange,
  options,
  testId,
  ariaLabel,
  label,
  ariaDescribedBy,
  disabled = false,
}: TabFilterProps): JSX.Element {
  const t = useTranslations("site");
  const select = (
    <Select
      value={value}
      onChange={(e) => {
        onChange(e.target.value);
      }}
      data-testid={testId}
      aria-label={label ? undefined : (ariaLabel ?? t("tabs.filterAria"))}
      aria-describedby={ariaDescribedBy}
      disabled={disabled}
      className="sm:w-auto"
    >
      {options.map((opt) => (
        <option key={opt.value} value={opt.value}>
          {opt.label}
        </option>
      ))}
    </Select>
  );
  if (!label) return select;
  return <Field label={label}>{select}</Field>;
}
