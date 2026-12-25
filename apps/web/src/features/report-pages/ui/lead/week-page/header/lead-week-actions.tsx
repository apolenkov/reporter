"use client";

import Link from "next/link";
import type { JSX, ReactNode } from "react";

import { useTranslations } from "../../../../../../i18n/provider";

export interface LeadWeekActionsProps {
  readonly saveStatusShort: string | undefined; // aria-hidden, phones only
  /** Absent where the slides link belongs to the tabs line instead. */
  readonly slidesHref?: string | undefined;
  readonly more: ReactNode;
  readonly primary: ReactNode;
}

// The state line above says it in full, so large text drops this copy.
function PhoneSaveStatus({ text }: { readonly text: string }) {
  return (
    <div className="@container mr-auto min-w-0 flex-1 md:hidden">
      <span
        aria-hidden="true"
        className="block truncate text-sm text-[var(--color-muted-foreground)] @max-[5rem]:hidden"
      >
        {text}
      </span>
    </div>
  );
}

function SlidesActionLink({ href }: { readonly href: string }): JSX.Element {
  const t = useTranslations("leadHeader");
  return (
    <Link
      href={href}
      scroll={false}
      className="hidden min-h-[var(--touch-target-min)] items-center rounded-[var(--radius)] px-3 text-sm font-medium text-[var(--color-foreground)] hover:bg-[var(--color-surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)] md:inline-flex"
    >
      {t("toolbar.slides")}
    </Link>
  );
}

// One group in the DOM: beside the title on a wide screen, pinned to the bottom
// of a phone by the page styles. The positioned root also anchors the menu.
export function LeadWeekActions({
  saveStatusShort,
  slidesHref,
  more,
  primary,
}: LeadWeekActionsProps): JSX.Element {
  const tc = useTranslations("common");
  // On a phone only the save status, the primary actions and this menu are visible
  // (the slides link belongs to the tabs line below md). When only the menu is
  // left, the pinned bar hides itself and the menu returns to the header line:
  // in flow it hugs the right edge instead of wrapping below the title.
  const menuOnly = primary === null && saveStatusShort === undefined;
  return (
    <div
      className={`lead-week-actions flex min-w-0 items-center justify-end gap-2 max-md:relative ${
        menuOnly ? "max-md:ml-auto max-md:shrink-0" : "max-md:w-full"
      } md:ml-auto md:shrink-0`}
      data-print-hide="true"
      data-menu-only={menuOnly ? "true" : undefined}
      data-testid="lead-week-actions"
      role="group"
      aria-label={tc("toolbar.documentActions")}
    >
      {saveStatusShort ? <PhoneSaveStatus text={saveStatusShort} /> : null}
      {slidesHref === undefined ? null : <SlidesActionLink href={slidesHref} />}
      <div className="shrink-0">{more}</div>
      <div className="flex min-w-0 justify-end">{primary}</div>
    </div>
  );
}
