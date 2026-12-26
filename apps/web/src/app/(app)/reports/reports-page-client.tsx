"use client";

import type { Role } from "@weeklyreport/shared";
import type { JSX } from "react";

import { HistoryPanel, HistoryToolbar, useHistoryData } from "../../../features/period";
import { type AppTranslator, useTranslations } from "../../../i18n/provider";
import { isHead, isLead as isLeadRole, isViewer } from "../../../shared/lib/auth/role-predicates";
import { useSession } from "../../../shared/lib/auth/session-provider";
import { WholeWords } from "../../../shared/ui/layout/whole-words";

function historySubtitleForRole(role: Role | null, t: AppTranslator<"headReports">): string {
  if (isLeadRole(role)) return t("history.subtitleLead");
  if (isHead(role)) return t("history.subtitleHead");
  if (isViewer(role)) return t("history.subtitleViewer");
  return t("history.subtitleDefault");
}

function HistoryHeader({
  role,
  isSessionLoading,
}: {
  readonly role: Role | null;
  readonly isSessionLoading: boolean;
}) {
  const t = useTranslations("headReports");
  return (
    <header>
      <h1 className="font-[family-name:var(--font-sans)] text-2xl font-semibold tracking-tight text-[var(--color-primary)]">
        <WholeWords text={t("history.title")} />
      </h1>
      <p className="mt-1 min-h-5 text-sm text-[var(--color-muted-foreground)]">
        {isSessionLoading ? null : historySubtitleForRole(role, t)}
      </p>
    </header>
  );
}

// One role-defaulted history view: leads get personal History, everyone else
// compiled. No tab state and no `tab` query parameter; Archive is local, non-URL
// state so the address bar stays stable when the switch is flipped.
export function ReportsPageClient(): JSX.Element {
  const t = useTranslations("headReports");
  const { user, isLoading: isSessionLoading } = useSession();
  const role = user?.role ?? null;
  const history = useHistoryData(role);

  return (
    <div className="space-y-6">
      <HistoryHeader role={role} isSessionLoading={isSessionLoading} />

      <HistoryToolbar
        role={role}
        includeArchive={history.includeArchive}
        archiveCount={history.archiveCount}
        onArchiveChange={history.setIncludeArchive}
      />

      <HistoryPanel
        entries={history.entries}
        streak={history.streak}
        truncated={history.truncated}
        includeArchive={history.includeArchive}
        isLoading={isSessionLoading || history.isLoading}
        failure={history.failure}
        summaryTitle={history.isLead ? t("history.summaryLead") : t("history.summaryPortfolio")}
        isLead={history.isLead}
      />
    </div>
  );
}
