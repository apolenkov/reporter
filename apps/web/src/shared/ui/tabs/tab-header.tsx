"use client";

import { Badge } from "@weeklyreport/ui/components/ui/badge";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { Input, Select } from "@weeklyreport/ui/components/ui/forms/controls";
import { Field } from "@weeklyreport/ui/components/ui/forms/field";
import { Fragment, type JSX, type ReactNode } from "react";

import { useTranslations } from "../../../i18n/provider";
import { WholeWords } from "../layout/whole-words";
import { HeaderFilters } from "./tab-header-filters";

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

function CountBadge({ count }: { readonly count: ReactNode }) {
  return (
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
  );
}

function HeaderIdentity({ title, description, count, actions }: HeaderIdentityProps): JSX.Element {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-2 sm:flex sm:flex-wrap sm:items-start sm:justify-between sm:gap-x-4">
      <div className="contents sm:flex sm:min-w-0 sm:flex-1 sm:flex-col sm:gap-1">
        <div className="contents sm:flex sm:flex-wrap sm:items-center sm:gap-2">
          <h2 className="section-title col-start-1 row-start-1 min-w-0 break-words sm:col-auto sm:row-auto">
            <WholeWords text={title} />
          </h2>
          {count === undefined || count === null ? null : <CountBadge count={count} />}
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

function FilterOptions({ options }: { readonly options: readonly TabFilterOption[] }) {
  return options.map((opt) => (
    <option key={opt.value} value={opt.value}>
      {opt.label}
    </option>
  ));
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
      // A native select grows to its longest option: cap it and show an
      // ellipsis instead of letting one filter push the row apart.
      className="min-w-0 max-w-full truncate sm:w-auto sm:max-w-56"
    >
      <FilterOptions options={options} />
    </Select>
  );
  return label ? <Field label={label}>{select}</Field> : select;
}
