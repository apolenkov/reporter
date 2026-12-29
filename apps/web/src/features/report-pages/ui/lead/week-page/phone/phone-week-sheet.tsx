"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import { SheetContent, SheetHeader, SheetTitle } from "@weeklyreport/ui/components/ui/sheet/sheet";
import Link from "next/link";
import { type JSX, type KeyboardEvent, useRef } from "react";

import { useTranslations } from "../../../../../../i18n/provider";
import { MENU_LINE_CLASS } from "../../../../../../shared/ui/report-shell/menu-line";
import { PeriodNavigator, PeriodWeekList } from "../../../../../period";
import {
  FillFromEntry,
  FullDeadline,
  slidesHrefOf,
  ViewPreferences,
} from "../header/lead-week-more-items";
import type { LeadWeekPageHeaderProps } from "../header/lead-week-page-header";

interface PhoneWeekSheetProps {
  readonly header: Pick<LeadWeekPageHeaderProps, "view" | "pendingInput">;
  readonly onOpenChange: (open: boolean) => void;
}

function ArchiveLine({ view }: Pick<LeadWeekPageHeaderProps, "view">) {
  const t = useTranslations("leadHeader");
  if (!view.viewModel.hasArchivedPeriods) return null;
  return (
    <Button
      variant="bare"
      type="button"
      aria-expanded={view.showArchivePeriods}
      onClick={() => {
        view.onShowArchivePeriodsChange(!view.showArchivePeriods);
      }}
      className="min-h-11 w-full text-left text-sm font-medium text-brand-accent"
    >
      {view.showArchivePeriods ? t("week.hideClosed") : t("week.showClosed")}
    </Button>
  );
}

function Weeks({ header, onOpenChange }: Omit<PhoneWeekSheetProps, "open">) {
  const { view } = header;
  return (
    <div className="px-4">
      <PeriodWeekList
        periods={view.viewModel.visiblePeriods}
        leadSubmittedAt={view.data.byPeriodData?.section.submittedAt ?? null}
        onChosen={() => {
          onOpenChange(false);
        }}
      />
      <ArchiveLine view={view} />
    </div>
  );
}

function ReportActions({ header }: Pick<PhoneWeekSheetProps, "header">) {
  const t = useTranslations("leadHeader");
  const { view, pendingInput } = header;
  return (
    <div
      role="group"
      aria-label={t("header.actionsLegend")}
      className="grid min-w-0 justify-items-start gap-1 border-t border-border-subtle px-4 pt-2 pb-4"
    >
      <Link href={slidesHrefOf(view)} scroll={false} className={MENU_LINE_CLASS}>
        {t("toolbar.slides")}
      </Link>
      <FillFromEntry view={view} pendingInput={pendingInput} />
      <ViewPreferences view={view} showVisibility />
      <FullDeadline view={view} />
    </div>
  );
}

function focusLastAction(event: KeyboardEvent<HTMLHeadingElement>) {
  // Radix loops between tabbable controls. The initial title is outside that loop.
  if (event.key !== "Tab" || !event.shiftKey) return;
  const sheet = event.currentTarget.closest('[role="dialog"]');
  const actions = sheet?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)");
  const close = actions?.item(actions.length - 1);
  if (!close) return;
  event.preventDefault();
  close.focus();
}

/** The weeks and the rare actions of the report. The sheet lets the lists it opens stand above it. */
export function PhoneWeekSheet({ header, onOpenChange }: PhoneWeekSheetProps): JSX.Element {
  const t = useTranslations("leadHeader");
  const title = useRef<HTMLHeadingElement>(null);
  return (
    <SheetContent
      nonModalBackdrop
      onOpenAutoFocus={(event) => {
        // An unavailable action may open its tooltip and consume the first Escape.
        event.preventDefault();
        title.current?.focus();
      }}
      side="bottom"
      aria-describedby={undefined}
      className="max-h-[85dvh] gap-0 overflow-y-auto overscroll-contain rounded-t-lg"
    >
      <SheetHeader className="flex-row items-center justify-between gap-2 pr-14">
        <SheetTitle ref={title} tabIndex={-1} onKeyDown={focusLastAction}>
          {t("week.week")}
        </SheetTitle>
        <PeriodNavigator parts="arrows" periods={header.view.viewModel.visiblePeriods} />
      </SheetHeader>
      <Weeks header={header} onOpenChange={onOpenChange} />
      <ReportActions header={header} />
    </SheetContent>
  );
}
