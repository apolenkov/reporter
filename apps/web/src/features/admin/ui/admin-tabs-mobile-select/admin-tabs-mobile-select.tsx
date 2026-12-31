"use client";

import { useQuery } from "@tanstack/react-query";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@weeklyreport/ui/components/ui/dropdown-menu";
import { ChevronDown, CornerUpLeft, type LucideIcon, TriangleAlert } from "lucide-react";
import Link from "next/link";
import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { useQueryErrorHandler } from "../../../../shared/hooks/query/use-query-error-handler";
import { useTRPC } from "../../../../shared/lib/trpc/trpc-context";
import { ADMIN_ROUTE } from "../../../../shared/ui/navigation/nav-links/nav-links";
import { ADMIN_TAB_GROUPS, type AdminTab } from "../../model/admin-tab-dependencies";
import { usePeriodActions } from "../users-tab/admin-home-actions";
import { AdminTabGroupLabel } from "./page-chrome/admin-page-chrome";

const DLQ_COUNT_POLL_MS = 30_000;

interface Props {
  readonly activeTab: AdminTab;
}

interface MobileAlertLinkProps {
  readonly icon: LucideIcon;
  readonly value: number | null;
  readonly accessibleCount: string;
  readonly href: string;
  readonly testId: string;
}

function MobileAlertLink({
  accessibleCount,
  href,
  testId,
  icon: Icon,
  value,
}: MobileAlertLinkProps) {
  return (
    <Link
      href={href}
      aria-label={accessibleCount}
      className="inline-flex min-h-11 min-w-[var(--touch-target-min)] items-center justify-center rounded-md border border-[var(--color-border)] bg-[var(--color-card)] px-1 text-sm font-semibold sm:px-2 sm:py-1 text-[var(--color-muted-foreground)] transition-colors hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)] focus-visible:ring-offset-2"
    >
      <span data-testid={testId} className="max-sm:sr-only">
        {accessibleCount}
      </span>
      <span
        className="hidden flex-col items-center gap-2 text-xs leading-none max-sm:flex"
        aria-hidden="true"
      >
        <Icon size={16} />
        {value ?? "?"}
      </span>
    </Link>
  );
}

interface SectionAlert {
  readonly count: number;
  readonly unavailable: boolean;
}

function useAdminAlertCounts(): { readonly reopen: SectionAlert; readonly dlq: SectionAlert } {
  const trpc = useTRPC();
  const reopenCountQuery = useQuery(
    trpc.admin.pendingReopenCount.queryOptions(undefined, {
      refetchOnWindowFocus: true,
      staleTime: 15_000,
    }),
  );
  const dlqCountQuery = useQuery({
    ...trpc.admin.dlqCount.queryOptions(),
    refetchInterval: DLQ_COUNT_POLL_MS,
  });
  useQueryErrorHandler(reopenCountQuery, {
    component: "AdminTabsMobileAlerts",
    event: "admin.pending_reopen_count.load_failed",
    procedure: "admin.pendingReopenCount",
  });
  useQueryErrorHandler(dlqCountQuery, {
    component: "AdminTabsMobileAlerts",
    event: "admin.dlq_count.load_failed",
    procedure: "admin.dlqCount",
  });
  return {
    reopen: {
      count: reopenCountQuery.data?.count ?? 0,
      unavailable: reopenCountQuery.isError,
    },
    dlq: { count: dlqCountQuery.data?.count ?? 0, unavailable: dlqCountQuery.isError },
  };
}

function hasSectionAlert({ count, unavailable }: SectionAlert): boolean {
  return unavailable || count > 0;
}

function ReopenAlertLink({ count, unavailable }: SectionAlert) {
  const t = useTranslations("adminCore");
  return (
    <MobileAlertLink
      accessibleCount={
        unavailable ? t("shell.reopenUnavailable") : t("shell.reopenPendingCount", { count })
      }
      href={`${ADMIN_ROUTE}?tab=reopen`}
      icon={CornerUpLeft}
      value={unavailable ? null : count}
      testId="mobile-reopen-tab-count"
    />
  );
}

function DlqAlertLink({ count, unavailable }: SectionAlert) {
  const t = useTranslations("adminCore");
  return (
    <MobileAlertLink
      accessibleCount={
        unavailable ? t("shell.dlqUnavailable") : t("shell.dlqFailedCount", { count })
      }
      href={`${ADMIN_ROUTE}?tab=jobs`}
      icon={TriangleAlert}
      value={unavailable ? null : count}
      testId="mobile-jobs-tab-count"
    />
  );
}

// An alert leads to a section, so it is not repeated on that section.
function AdminTabsMobileAlerts({ activeTab }: Props) {
  const t = useTranslations("adminCore");
  const { reopen, dlq } = useAdminAlertCounts();
  const showReopen = activeTab !== "reopen" && hasSectionAlert(reopen);
  const showDlq = activeTab !== "jobs" && hasSectionAlert(dlq);

  if (!showReopen && !showDlq) return null;

  return (
    <nav
      aria-label={t("shell.alertsAria")}
      className="flex shrink-0 items-center gap-2 sm:shrink sm:flex-wrap"
    >
      {showReopen && <ReopenAlertLink {...reopen} />}
      {showDlq && <DlqAlertLink {...dlq} />}
    </nav>
  );
}

function AdminTabPickerTrigger({ activeTab }: Props) {
  const t = useTranslations("nav");
  return (
    <DropdownMenuTrigger
      aria-labelledby="admin-tab-picker-label admin-tab-picker-value"
      className="flex min-h-11 w-full items-center gap-2 rounded-md border border-[var(--color-border)] bg-[var(--color-card)] px-2 text-sm sm:text-compact font-medium text-[var(--color-foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)] focus-visible:ring-offset-2"
    >
      <span id="admin-tab-picker-value">{t(`adminTabs.${activeTab}`)}</span>
      <ChevronDown className="shrink-0" size={16} aria-hidden="true" />
    </DropdownMenuTrigger>
  );
}

interface AdminTabMenuGroupProps extends Props {
  readonly id: (typeof ADMIN_TAB_GROUPS)[number]["id"];
  readonly tabs: (typeof ADMIN_TAB_GROUPS)[number]["tabs"];
}

function OutstandingWeeks() {
  const { weeks } = usePeriodActions();
  return weeks.map(({ key, href, label }) => (
    <DropdownMenuItem key={key} asChild className="min-h-11 whitespace-normal px-3">
      <Link href={href}>{label}</Link>
    </DropdownMenuItem>
  ));
}

function AdminTabMenuGroup({ id, tabs, activeTab }: AdminTabMenuGroupProps) {
  const t = useTranslations("nav");
  return (
    <div
      role="group"
      aria-labelledby={`admin-tab-menu-${id}`}
      className="py-1 not-first:border-t not-first:border-[var(--color-border)] not-first:pt-2"
    >
      <AdminTabGroupLabel id={`admin-tab-menu-${id}`} group={id} />
      {tabs.map((tab) => (
        <DropdownMenuItem key={tab} asChild className="min-h-11 px-3">
          <Link
            href={`${ADMIN_ROUTE}?tab=${tab}`}
            aria-current={tab === activeTab ? "page" : undefined}
            className="aria-[current=page]:bg-[var(--color-success)] aria-[current=page]:font-semibold aria-[current=page]:text-[var(--color-brand-accent)]"
          >
            {t(`adminTabs.${tab}`)}
          </Link>
        </DropdownMenuItem>
      ))}
      {id === "reporting" && <OutstandingWeeks />}
    </div>
  );
}

// Links in a menu, not a native select: arrow keys move through the sections and
// only Enter or a tap opens one.
export function AdminTabsMobileSelect({ activeTab }: Props): JSX.Element {
  const t = useTranslations("adminCore");

  return (
    <div className="flex items-center gap-2 xl:hidden">
      <div className="min-w-0 flex-1">
        <span id="admin-tab-picker-label" className="sr-only">
          {t("shell.mobileTabLabel")}
        </span>
        <DropdownMenu>
          <AdminTabPickerTrigger activeTab={activeTab} />
          <DropdownMenuContent
            align="start"
            className="w-[min(22rem,calc(100vw-1rem))] max-h-[var(--radix-dropdown-menu-content-available-height)] overflow-y-auto"
          >
            {ADMIN_TAB_GROUPS.map(({ id, tabs }) => (
              <AdminTabMenuGroup key={id} id={id} tabs={tabs} activeTab={activeTab} />
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <AdminTabsMobileAlerts activeTab={activeTab} />
    </div>
  );
}
