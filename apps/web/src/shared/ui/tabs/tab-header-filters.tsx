import { Button } from "@weeklyreport/ui/components/ui/button";
import { type JSX, type ReactNode, useId, useState } from "react";

import { useTranslations } from "../../../i18n/provider";

const FILTERS_PANEL_BASE =
  "w-full flex-col gap-3 rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-card)] p-3 sm:w-auto sm:flex-row sm:flex-wrap sm:items-end sm:border-0 sm:bg-transparent sm:p-0";
const FILTERS_PANEL_OPEN = `${FILTERS_PANEL_BASE} flex`;
const FILTERS_PANEL_CLOSED = `${FILTERS_PANEL_BASE} hidden sm:flex`;
interface HeaderFiltersProps {
  readonly search: ReactNode | undefined;
  readonly filters: ReactNode | undefined;
  readonly filtersActiveCount: number;
  readonly testId: string;
}

function FiltersToggle({
  open,
  panelId,
  count,
  testId,
  onToggle,
}: {
  readonly open: boolean;
  readonly panelId: string;
  readonly count: number;
  readonly testId: string;
  readonly onToggle: () => void;
}) {
  const t = useTranslations("common");
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      className="shrink-0 whitespace-nowrap sm:hidden"
      aria-expanded={open}
      aria-controls={panelId}
      onClick={onToggle}
      data-testid={`${testId}-filters-toggle`}
    >
      {t("filters.toggle", { count })}
    </Button>
  );
}

const isShown = (node: ReactNode): boolean => node !== undefined && node !== null;

function CollapsibleFilters({
  filters,
  count,
  testId,
  open,
  panelId,
  onToggle,
}: {
  readonly filters: ReactNode;
  readonly count: number;
  readonly testId: string;
  readonly open: boolean;
  readonly panelId: string;
  readonly onToggle: () => void;
}) {
  return (
    <>
      <FiltersToggle {...{ open, panelId, count, testId, onToggle }} />
      <div id={panelId} className={open ? FILTERS_PANEL_OPEN : FILTERS_PANEL_CLOSED}>
        {filters}
      </div>
    </>
  );
}

export function HeaderFilters({
  search,
  filters,
  filtersActiveCount,
  testId,
}: HeaderFiltersProps): JSX.Element | null {
  const [filtersOpen, setFiltersOpen] = useState(false);
  const panelId = useId();
  const hasFilters = isShown(filters);
  if (!hasFilters && !isShown(search)) return null;
  const toggle = () => {
    setFiltersOpen((open) => !open);
  };
  const panel = { open: filtersOpen, panelId, count: filtersActiveCount, testId };

  return (
    <div className="flex flex-wrap items-center gap-2 sm:flex-row sm:flex-wrap sm:items-end sm:gap-3">
      {isShown(search) ? (
        <div className="min-w-0 grow basis-40 sm:w-auto sm:flex-none">{search}</div>
      ) : null}
      {hasFilters ? <CollapsibleFilters {...panel} filters={filters} onToggle={toggle} /> : null}
    </div>
  );
}
