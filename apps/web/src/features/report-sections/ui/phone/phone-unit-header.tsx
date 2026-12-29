"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import { ChevronDown } from "lucide-react";
import type { JSX } from "react";
import { flushSync } from "react-dom";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { statusDotClassName, statusLabel } from "../../../../shared/lib/status/status-presentation";
import { WholeWords } from "../../../../shared/ui/layout/whole-words";
import { recordCountsText } from "../overview-record-context/overview-unit-records";
import { UnitKind, type WeekIssueKey } from "../week-page/week-unit-header";
import { type PhoneUnitActions, PhoneUnitMenu } from "./phone-unit-menu";

interface PhoneUnitHeaderProps {
  readonly row: PhoneUnitActions & { readonly panelId: string };
  readonly issues: readonly WeekIssueKey[];
  readonly collapsed: boolean;
  readonly setCollapsed: (value: boolean) => void;
}

/** Another card folds when this one opens. The pressed header stays under the finger. */
function toggleInPlace(header: HTMLElement, toggle: () => void): void {
  const before = header.getBoundingClientRect().top;
  flushSync(toggle);
  const moved = header.getBoundingClientRect().top - before;
  if (moved === 0) return;
  header.closest(".lead-completion-scrollport")?.scrollBy({ top: moved, behavior: "instant" });

  // At the top of a short list there is no more scroll to give back.
  const gap = before - header.getBoundingClientRect().top;
  if (gap <= 0 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  header
    .closest("article")
    ?.parentElement?.animate(
      { paddingBlockStart: [`${gap}px`, "0px"] },
      { duration: 180, easing: "ease-out" },
    );
}

function useRisksText({ unit }: PhoneUnitActions): string {
  const t = useTranslations("leadOverview");
  const records = unit.records ?? [];
  return records.length > 0 ? recordCountsText(records, t) : t("wp.noRisks");
}

function FoldedFacts({ row, issues }: Pick<PhoneUnitHeaderProps, "row" | "issues">) {
  const t = useTranslations("leadOverview");
  const { currentWeek, nextWeek } = row.unit.columns;
  const count = currentWeek.items.length + nextWeek.items.length;
  const risks = useRisksText(row);
  if (issues.length > 0)
    return (
      <>
        <span className="text-destructive">
          {[...new Set(issues)].map((key) => t(`wp.${key}`)).join(" · ")}
        </span>
        {` · ${risks}`}
      </>
    );
  return <span>{`${t("ph.entries", { count })} · ${risks}`}</span>;
}

function OpenFacts({ row }: Pick<PhoneUnitHeaderProps, "row">) {
  const t = useTranslations("leadOverview");
  const locale = useAppLocale();
  const { unit, health } = row;
  const status = health?.status ?? unit.status;
  const facts = [
    statusLabel(status, "screen", locale),
    unit.historical ? t("sh.hi") : null,
    useRisksText(row),
  ];
  return (
    <>
      <span
        aria-hidden="true"
        className={`me-1.5 inline-block size-2 rounded-full ${statusDotClassName(status)}`}
      />
      {facts.filter(Boolean).join(" · ")}
    </>
  );
}

function UnitSummary({ row, issues, collapsed }: Omit<PhoneUnitHeaderProps, "setCollapsed">) {
  return (
    <>
      <span className="phone-unit-name flex min-w-0 items-center gap-2 leading-5 font-semibold">
        <UnitKind kind={row.unit.kind} />
        <span className="min-w-0">
          <WholeWords text={row.unit.name} />
        </span>
        <ChevronDown
          aria-hidden="true"
          className={`ms-auto size-4 shrink-0 ${collapsed ? "-rotate-90" : ""}`}
        />
      </span>
      <span className="min-w-0 text-xs font-normal text-muted-foreground">
        {collapsed ? <FoldedFacts row={row} issues={issues} /> : <OpenFacts row={row} />}
      </span>
    </>
  );
}

/** The name, one line of facts below it, and the actions behind the dots. The name folds the card. */
export function PhoneUnitHeader(props: PhoneUnitHeaderProps): JSX.Element {
  const { row, issues, collapsed, setCollapsed } = props;
  return (
    <div
      data-testid="week-header"
      className="phone-unit-heading flex min-w-0 items-center gap-2 px-3.5 py-1"
    >
      <h4 className="min-w-0 flex-1">
        <Button
          variant="bare"
          type="button"
          data-unit-collapse=""
          aria-expanded={!collapsed}
          aria-controls={`${row.panelId}-body`}
          onClick={(event) => {
            toggleInPlace(event.currentTarget, () => {
              setCollapsed(!collapsed);
            });
          }}
          className="grid min-h-13 w-full min-w-0 content-center gap-0.5 rounded-md text-left"
        >
          <UnitSummary {...{ row, issues, collapsed }} />
        </Button>
      </h4>
      <PhoneUnitMenu row={row} />
    </div>
  );
}
