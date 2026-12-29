import type { Metadata } from "next";
import Link from "next/link";
import { getLocale } from "next-intl/server";
import type { JSX } from "react";

import {
  ADMIN_TAB_GROUPS,
  ADMIN_TAB_LABELS,
  AdminPageHeading,
  AdminPanel,
  type AdminTab,
  AdminTabGroupLabel,
  AdminTabLabel,
  AdminTabsMobileSelect,
  AdminTabsNavLabel,
  isAdminTab,
  JobsTabLabel,
} from "../../../features/admin";
import { ReopenTabLabel } from "../../../features/review";
import { resolveLocale } from "../../../i18n/config";
import { createTranslatorFor } from "../../../i18n/translate";
import { ADMIN_ROUTE } from "../../../shared/ui/navigation/nav-links/nav-links";

interface Props {
  readonly searchParams: Promise<{
    tab?: string | string[];
    filter?: string | string[];
  }>;
}

const resolveTab = (tab: string | string[] | undefined): AdminTab => {
  if (tab === "activities") return "products";
  return typeof tab === "string" && isAdminTab(tab) ? tab : "users";
};

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const [{ tab }, locale] = await Promise.all([searchParams, getLocale().then(resolveLocale)]);
  const t = createTranslatorFor(locale, "nav");
  return { title: t("pages.adminSection", { section: t(`adminTabs.${resolveTab(tab)}`) }) };
}

function TabLink({ tab, active }: { readonly tab: AdminTab; readonly active: boolean }) {
  return (
    <Link
      href={`${ADMIN_ROUTE}?tab=${tab}`}
      className={`relative flex min-h-[var(--touch-target-min)] items-center gap-2 rounded-[var(--radius-pill)] px-3 py-2 text-sm font-semibold capitalize tracking-normal transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)] focus-visible:ring-offset-2 ${
        active
          ? "bg-[var(--color-brand-accent)] text-[var(--color-primary-foreground)] shadow-[0_0.0625rem_0.1875rem_var(--color-ring)]"
          : "text-[var(--color-muted-foreground)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-foreground)]"
      }`}
      aria-current={active ? "page" : undefined}
    >
      {tab === "reopen" && <ReopenTabLabel />}
      {tab === "jobs" && <JobsTabLabel />}
      {tab !== "reopen" && tab !== "jobs" && (
        <AdminTabLabel tab={tab} canonicalLabel={ADMIN_TAB_LABELS[tab]} />
      )}
    </Link>
  );
}

// The strip needs the full page width; below xl AdminTabsMobileSelect takes over.
function AdminTabsStrip({ activeTab }: { readonly activeTab: AdminTab }) {
  return (
    <nav aria-labelledby="admin-tabs-nav-label" className="hidden xl:block">
      <AdminTabsNavLabel id="admin-tabs-nav-label" />
      <div className="flex flex-wrap gap-x-4 gap-y-2 rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-card)] p-2 shadow-[var(--shadow-card-resting)]">
        {ADMIN_TAB_GROUPS.map(({ id, tabs }) => (
          <div key={id} role="group" aria-labelledby={`admin-tab-group-${id}`}>
            <AdminTabGroupLabel id={`admin-tab-group-${id}`} group={id} />
            <div className="flex flex-wrap gap-2">
              {tabs.map((tab) => (
                <TabLink key={tab} tab={tab} active={tab === activeTab} />
              ))}
            </div>
          </div>
        ))}
      </div>
    </nav>
  );
}

// Tab order lives with ADMIN_TABS (admin-tab-dependencies.ts).
export default async function AdminPage({ searchParams }: Props): Promise<JSX.Element> {
  const { tab, filter } = await searchParams;
  const activeTab = resolveTab(tab);
  const intro = activeTab === "jobs" ? "" : "max-sm:[&_[data-tab-intro]]:sr-only";
  const productFilter = typeof filter === "string" ? filter : null;

  return (
    <main id="main-content" tabIndex={-1} className="operational-paper-shell flex-1">
      <div className="app-page-frame max-sm:py-2">
        <div className="app-page-stack max-sm:gap-2">
          <AdminPageHeading />

          <AdminTabsMobileSelect activeTab={activeTab} />
          <AdminTabsStrip activeTab={activeTab} />

          <div
            className={`rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-card)] p-2 shadow-sm sm:p-6 max-sm:[&_input[type=search]]:placeholder:text-compact ${intro} max-sm:[&_[data-tab-count]]:order-none max-sm:[&_[data-tab-count]]:basis-auto max-sm:[&_header_.section-title]:sr-only`}
          >
            <AdminPanel activeTab={activeTab} productFilter={productFilter} />
          </div>
        </div>
      </div>
    </main>
  );
}
