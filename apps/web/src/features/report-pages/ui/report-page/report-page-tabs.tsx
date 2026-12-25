"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import Link from "next/link";
import type { JSX, ReactNode } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { useHydratedClient } from "../../../../shared/hooks/browser/use-hydrated-client";
import { type ReviewMode, ReviewModeToggle } from "../../../review";
import type { ReportPageControls } from "./report-page-controls";

const SCOPES = [
  { value: "product", labelKey: "page.byProduct", slidesKey: "page.product" },
  { value: "lead", labelKey: "page.byLead", slidesKey: "page.leads" },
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

export function ScopeTabs({
  controls,
  labels,
}: {
  readonly controls: ReportPageControls;
  readonly labels: "labelKey" | "slidesKey";
}): JSX.Element {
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
          {t(scope[labels])}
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
      {controls ? <ScopeTabs controls={controls} labels="labelKey" /> : null}
      {review ? (
        <div className="max-md:basis-full max-md:py-2 md:-mb-px">
          <ReviewModeToggle value={review.value} onChange={review.onChange} />
        </div>
      ) : null}
    </div>
  );
}
