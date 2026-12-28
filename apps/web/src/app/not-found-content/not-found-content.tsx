"use client";

import { useQuery } from "@tanstack/react-query";
import dynamic from "next/dynamic";
import type { JSX } from "react";

import { KeyboardCommandsProvider } from "../../features/keyboard-commands";
import { useTranslations } from "../../i18n/provider";
import { SessionProvider, useSession } from "../../shared/lib/auth/session-provider";
import { useTRPC } from "../../shared/lib/trpc/trpc-context";
import { PageState } from "../../shared/ui/feedback/page-state/page-state";
import { CURRENT_REPORT_ROUTE } from "../../shared/ui/feedback/page-state/report-states";
import { REPORTS_ROUTE } from "../../shared/ui/navigation/nav-links/nav-links";

// The root not-found boundary is also sent to guests on the sign-in page.
const NavBar = dynamic(() =>
  import("../../shared/ui/navigation/nav-bar/nav-bar").then((module) => module.NavBar),
);

export function GuestMessage(): JSX.Element {
  const t = useTranslations("site");
  return (
    <>
      <p className="text-lg font-bold text-[var(--color-brand-accent)]">{t("brand.name")}</p>
      <PageState
        title={t("notFound.title")}
        description={t("notFound.description")}
        links={[{ href: "/", label: t("notFound.goHome") }]}
      />
    </>
  );
}

export function NotFoundContent({ guest }: { readonly guest: JSX.Element }): JSX.Element {
  // Observe the provider's request without issuing a second session check.
  const trpc = useTRPC();
  const session = useQuery({ ...trpc.auth.me.queryOptions(), enabled: false });
  if (session.isError && session.data === undefined) return guest;
  return (
    <SessionProvider>
      <SessionPage guest={guest} />
    </SessionProvider>
  );
}

function SessionPage({ guest }: { readonly guest: JSX.Element }) {
  const t = useTranslations("site");
  const nav = useTranslations("nav");
  const { user } = useSession();
  const message = { title: t("notFound.title"), description: t("notFound.description") };

  if (!user) return guest;
  return (
    <KeyboardCommandsProvider>
      <div className="app-viewport bg-[var(--color-surface-muted)]">
        <NavBar />
        <main id="main-content" tabIndex={-1}>
          <PageState
            {...message}
            links={[
              { href: "/", label: t("notFound.goHome") },
              { href: CURRENT_REPORT_ROUTE[user.role], label: t("notFound.latestReport") },
              { href: REPORTS_ROUTE, label: nav("links.history") },
            ]}
          />
        </main>
      </div>
    </KeyboardCommandsProvider>
  );
}
