"use client";

import type { JSX } from "react";

import { KeyboardCommandsProvider } from "../../features/keyboard-commands";
import { useTranslations } from "../../i18n/provider";
import { useSession } from "../../shared/lib/auth/session-provider";
import { PageState } from "../../shared/ui/feedback/page-state/page-state";
import { CURRENT_REPORT_ROUTE } from "../../shared/ui/feedback/page-state/report-states";
import { NavBar } from "../../shared/ui/navigation/nav-bar/nav-bar";
import { REPORTS_ROUTE } from "../../shared/ui/navigation/nav-links/nav-links";

function GuestPage() {
  const t = useTranslations("site");
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="flex min-h-svh flex-col items-center justify-center bg-[var(--color-background)] p-3"
    >
      <p className="text-lg font-bold text-[var(--color-brand-accent)]">{t("brand.name")}</p>
      <PageState
        title={t("notFound.title")}
        description={t("notFound.description")}
        links={[{ href: "/", label: t("notFound.goHome") }]}
      />
    </main>
  );
}

export function NotFoundContent(): JSX.Element {
  const t = useTranslations("site");
  const nav = useTranslations("nav");
  const { user, isLoading } = useSession();
  const message = { title: t("notFound.title"), description: t("notFound.description") };

  if (isLoading)
    return <main id="main-content" tabIndex={-1} aria-busy="true" className="min-h-svh" />;
  if (!user) return <GuestPage />;
  return (
    <KeyboardCommandsProvider>
      <div className="app-viewport bg-[var(--color-surface-muted)]">
        <NavBar appearance="quiet" />
        <main id="main-content" tabIndex={-1}>
          <PageState
            {...message}
            links={[
              { href: CURRENT_REPORT_ROUTE[user.role], label: t("notFound.latestReport") },
              { href: REPORTS_ROUTE, label: nav("links.history") },
            ]}
          />
        </main>
      </div>
    </KeyboardCommandsProvider>
  );
}
