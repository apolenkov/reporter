"use client";

import { COMPILED_HISTORY_LIMIT } from "@weeklyreport/shared";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@weeklyreport/ui/components/ui/popover";
import { Ellipsis, Presentation } from "lucide-react";
import Link from "next/link";
import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { useHydratedClient } from "../../../../shared/hooks/browser/use-hydrated-client";
import { ArchiveToggle } from "../../../../shared/ui/report-shell/archive-toggle";
import { PeriodNavigator } from "../../../period";
import type { ReportPageControls } from "./report-page-controls";

export function SlidesLink({
  href,
  className,
}: {
  readonly href: string;
  readonly className: string;
}): JSX.Element {
  const t = useTranslations("headReports");
  return (
    <Button asChild variant="ghost" size="touch" className={className}>
      <Link href={href} data-print-hide="true">
        <Presentation aria-hidden="true" className="size-4" />
        {t("page.slides")}
      </Link>
    </Button>
  );
}

// The period list opens outside the panel; a press in it must not close the panel.
function keepForPeriodList(event: {
  readonly target: EventTarget | null;
  preventDefault: () => void;
}): void {
  if (event.target instanceof Element && event.target.closest('[role="listbox"]')) {
    event.preventDefault();
  }
}

interface MenuPartProps {
  readonly controls: ReportPageControls;
}

function MenuTrigger() {
  const t = useTranslations("headReports");
  const hydrated = useHydratedClient();
  return (
    <PopoverTrigger asChild>
      <Button
        type="button"
        variant="ghost"
        size="icon-touch"
        disabled={!hydrated}
        aria-label={t("page.more")}
        data-print-hide="true"
      >
        <Ellipsis aria-hidden="true" className="size-5" />
      </Button>
    </PopoverTrigger>
  );
}

function MenuActions({ controls }: MenuPartProps) {
  const site = useTranslations("site");
  const t = useTranslations("headReports");
  return (
    <>
      <span className="flex items-center gap-2 text-compact">
        <ArchiveToggle checked={controls.includeArchive} onChange={controls.setIncludeArchive} />
        {t("page.archivePeriods")}
      </span>
      {controls.historyTruncated ? (
        <span role="status" className="text-xs text-[var(--color-muted-foreground)]">
          {t("viewer.showingLatest", { count: COMPILED_HISTORY_LIMIT })}
        </span>
      ) : null}
      {controls.view === "slides" ? null : (
        <SlidesLink href={controls.slidesHref} className="justify-start md:hidden" />
      )}
      {controls.audience === "head" ? (
        <Button asChild variant="ghost" size="touch" className="justify-start">
          <Link href="/pdf-exports">{site("pdf.openPdfExports")}</Link>
        </Button>
      ) : null}
    </>
  );
}

export function ReportPageMenu({ controls }: MenuPartProps): JSX.Element {
  const t = useTranslations("headReports");
  return (
    <Popover>
      <MenuTrigger />
      <PopoverContent
        align="end"
        aria-label={t("page.more")}
        onInteractOutside={keepForPeriodList}
        onFocusOutside={keepForPeriodList}
        className="grid w-72 gap-2"
      >
        {controls.historyError || controls.historyLoading ? null : (
          <PeriodNavigator
            parts="picker"
            periods={controls.periods}
            currentPeriodId={controls.currentPeriodId}
            urlBuilder={controls.urlBuilder}
          />
        )}
        <MenuActions controls={controls} />
      </PopoverContent>
    </Popover>
  );
}
