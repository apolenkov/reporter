"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import Link from "next/link";
import type { JSX, ReactNode } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { useHydratedClient } from "../../../../shared/hooks/browser/use-hydrated-client";
import { type ReviewMode, ReviewModeToggle } from "../../../review";
import type { ReportPageControls } from "./report-page-controls";

const SCOPES = [
  { value: "product", labelKey: "page.byProduct" },
  { value: "lead", labelKey: "page.byLead" },
] as const;

export function tabClass(active: boolean): string {
  return `-mb-px min-h-[var(--touch-target-min)] min-w-[var(--touch-target-min)] rounded-none border-b-2 px-0 text-sm ${
    active
      ? "border-[var(--color-brand-accent)] font-semibold text-[var(--color-foreground)]"
      : "border-transparent text-[var(--color-muted-foreground)]"
  }`;
}

/** A tab that leads to another address of the same report. */
export function ReportPageTabLink({
  href,
  active,
  children,
}: {
  readonly href: string;
  readonly active: boolean;
  readonly children: ReactNode;
}): JSX.Element {
  return (
    <Button asChild variant="bare" className={`inline-flex items-center ${tabClass(active)}`}>
      <Link href={href} scroll={false} aria-current={active ? "page" : undefined}>
        {children}
      </Link>
    </Button>
  );
}

interface SlidesTabsFrameProps {
  readonly scope: ReactNode;
  readonly fullscreen: ReactNode;
  readonly reportHref: string;
  readonly slidesHref: string;
  readonly labels: { readonly group: string; readonly report: string; readonly slides: string };
  readonly navigation?: boolean;
}

/** Common visual frame for the two slides toolbars; callers keep their own scope controls. */
export function SlidesTabsFrame(props: SlidesTabsFrameProps): JSX.Element {
  const { scope, fullscreen, reportHref, slidesHref, labels, navigation } = props;
  const View = navigation ? "nav" : "div";
  const role = navigation ? undefined : "group";
  return (
    <div
      data-testid="slides-view-tabs"
      data-print-hide="true"
      data-layout-key="report-context-toolbar"
      data-layout-stability="position-size"
      className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2"
    >
      {scope}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <View role={role} aria-label={labels.group} className="flex gap-6">
          <ReportPageTabLink href={reportHref} active={false}>
            {labels.report}
          </ReportPageTabLink>
          <ReportPageTabLink href={slidesHref} active>
            {labels.slides}
          </ReportPageTabLink>
        </View>
        <div className="[&_button]:min-h-[var(--touch-target-min)] [&_button]:px-0">
          {fullscreen}
        </div>
      </div>
    </div>
  );
}

export function ScopeTabs({ controls }: { readonly controls: ReportPageControls }): JSX.Element {
  const t = useTranslations("headReports");
  const hydrated = useHydratedClient();
  return (
    <div role="group" aria-label={t("viewer.recordScopeAria")} className="flex gap-6">
      {SCOPES.map((scope) => (
        <Button
          key={scope.value}
          type="button"
          variant="bare"
          disabled={!hydrated}
          aria-pressed={controls.scope === scope.value}
          className={tabClass(controls.scope === scope.value)}
          onClick={() => {
            controls.setScope(scope.value);
          }}
        >
          {t(scope.labelKey)}
        </Button>
      ))}
    </div>
  );
}

/** By product or by lead, and reading or reviewing. */
export function ReportPageTabs({
  controls,
  review,
}: {
  readonly controls: ReportPageControls | undefined;
  readonly review:
    { readonly value: ReviewMode; readonly onChange: (next: ReviewMode) => void } | undefined;
}): JSX.Element | null {
  if (!controls && !review) return null;
  return (
    <div
      data-print-hide="true"
      className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b border-[var(--color-border-subtle)]"
    >
      {controls ? <ScopeTabs controls={controls} /> : null}
      {review ? (
        <div className="max-md:basis-full max-md:py-2 md:-mb-px">
          <ReviewModeToggle value={review.value} onChange={review.onChange} />
        </div>
      ) : null}
    </div>
  );
}
