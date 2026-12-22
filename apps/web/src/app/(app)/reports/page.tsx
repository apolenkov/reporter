"use client";

import type { Role } from "@weeklyreport/shared";
import type { JSX } from "react";

import { HistoryPanel, HistoryToolbar, useHistoryData } from "../../../features/period";
import { type AppTranslator, useTranslations } from "../../../i18n/provider";
import { isHead, isLead as isLeadRole, isViewer } from "../../../shared/lib/auth/role-predicates";
import { useSession } from "../../../shared/lib/auth/session-provider";

function historySubtitleForRole(role: Role | null, t: AppTranslator<"headReports">): string {
  if (isLeadRole(role)) return t("history.subtitleLead");
  if (isHead(role)) return t("history.subtitleHead");
  if (isViewer(role)) return t("history.subtitleViewer");
  return t("history.subtitleDefault");
}

// One role-defaulted history view: leads get personal History, everyone else
// compiled. No tab state and no `tab` query parameter; Archive is local, non-URL
// state so the address bar stays stable when the switch is flipped.
export default function ReportsPage(): JSX.Element {
  const t = useTranslations("headReports");
  const { user, isLoading: isSessionLoading } = useSession();
  const role = user?.role ?? null;

  const {
    entries,
    streak,
    archiveCount,
    truncated,
    isLoading,
    failure,
    includeArchive,
    setIncludeArchive,
    isLead,
  } = useHistoryData(role);

  return (
    <main id="main-content" tabIndex={-1} className="min-h-screen bg-[var(--color-background)]">
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <div className="space-y-6">
          <header>
            <h1 className="font-[family-name:var(--font-sans)] text-2xl font-semibold tracking-tight text-[var(--color-primary)]">
              {t("history.title")}
            </h1>
            <p className="mt-1 min-h-5 text-sm text-[var(--color-muted-foreground)]">
              {isSessionLoading ? null : historySubtitleForRole(role, t)}
            </p>
          </header>

          <HistoryToolbar
            role={role}
            includeArchive={includeArchive}
            archiveCount={archiveCount}
            onArchiveChange={setIncludeArchive}
          />

          <HistoryPanel
            entries={entries}
            streak={streak}
            truncated={truncated}
            includeArchive={includeArchive}
            isLoading={isSessionLoading || isLoading}
            failure={failure}
            summaryTitle={isLead ? t("history.summaryLead") : t("history.summaryPortfolio")}
            isLead={isLead}
          />
        </div>
      </div>
    </main>
  );
}
