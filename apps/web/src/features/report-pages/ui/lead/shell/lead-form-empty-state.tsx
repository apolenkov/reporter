import Link from "next/link";
import type { ReactNode } from "react";
import type { JSX } from "react";

import { useTranslations } from "../../../../../i18n/provider";
import { REPORTS_ROUTE } from "../../../../../shared/ui/navigation/nav-links/nav-links";

export function LeadFormEmptyState({
  titleId,
  title,
  children,
}: {
  readonly titleId: string;
  readonly title: string;
  readonly children: ReactNode;
}): JSX.Element {
  const t = useTranslations("leadHeader");
  return (
    <section aria-labelledby={titleId} className="card-surface space-y-3 p-6">
      <h1
        id={titleId}
        className="font-[family-name:var(--font-sans)] text-2xl font-semibold tracking-tight text-[var(--color-primary)]"
      >
        {title}
      </h1>
      {children}
      <Link
        href={REPORTS_ROUTE}
        className="inline-flex min-h-[var(--touch-target-min)] items-center text-sm font-medium text-[var(--color-primary)] underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]"
      >
        {t("page.historyLink")}
      </Link>
    </section>
  );
}
