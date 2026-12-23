"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { type JSX, useState } from "react";

import { useHydratedClient } from "../../hooks/browser/use-hydrated-client";
import { useSession } from "../../lib/auth/session-provider";
import { getScalarSearchParam } from "../../lib/navigation/scalar-search-param";
import { webEnv } from "../../lib/runtime/web-env";
import { DesktopNav } from "./desktop-nav";
import { MobileNav } from "./mobile-nav";
import { isActiveLink } from "./nav-active";
import { buildNavBarModel, type LeadReportNotice, navLinkMark } from "./nav-bar-model";
import { NavBrand } from "./nav-brand";
import { NavRightRail } from "./nav-links/nav-right-rail";

// The report controls drop the one-shot `source` marker from the URL, so the menu
// keeps the origin until the reader leaves that report.
function useOpenedFromStatus(pathname: string): boolean {
  const marked = getScalarSearchParam(useSearchParams(), "source") === "status";
  const [statusPathname, setStatusPathname] = useState<string | null>(null);
  const nextPathname = marked || statusPathname === pathname ? pathname : null;
  if (nextPathname !== statusPathname) setStatusPathname(nextPathname);
  return nextPathname !== null;
}

export interface NavBarProps {
  readonly leadReportNotice?: LeadReportNotice | null | undefined;
}

export function NavBar({ leadReportNotice }: NavBarProps = {}): JSX.Element {
  const pathname = usePathname();
  const openedFromStatus = useOpenedFromStatus(pathname);
  const { user, organization, isLoading: sessionLoading } = useSession();
  const hydrated = useHydratedClient();
  const feedbackInboxRoles = webEnv.productFeedbackInboxRoles();

  const model = buildNavBarModel({
    user,
    organization,
    sessionLoading,
    hydrated,
    productFeedbackInboxEnabled:
      webEnv.productFeedback() && user !== null && feedbackInboxRoles.includes(user.role),
  });
  const links = model.visibleLinks.map((link) => ({
    ...link,
    active: isActiveLink(pathname, link.href, model.role, openedFromStatus),
    mark: navLinkMark(link, leadReportNotice),
  }));

  return (
    <header className="w-full bg-[var(--color-card)]" data-testid="nav-bar">
      {/* The actions keep their full width and the identity gives way, so nothing covers the links. */}
      <div className="mx-auto grid max-w-7xl grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 px-4 sm:px-6 lg:px-8 xl:grid-cols-[minmax(0,1fr)_auto_minmax(max-content,1fr)]">
        <NavBrand
          role={model.role}
          userName={model.userName}
          department={model.department}
          sessionLoading={model.sessionLoading}
        />

        <DesktopNav links={links} />

        <NavRightRail
          sessionLoading={model.sessionLoading}
          hasUser={model.userName !== null}
          menu={
            model.role !== null && model.userName !== null ? (
              <MobileNav
                links={links}
                role={model.role}
                initials={model.initials}
                userName={model.userName}
                department={model.department}
              />
            ) : null
          }
        />
      </div>

      {/* Teal bottom accent — 3px tealA, rounded top corners. */}
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div
          className="h-[3px] rounded-t bg-[var(--color-brand-accent)]"
          data-testid="nav-accent"
        />
      </div>
    </header>
  );
}
