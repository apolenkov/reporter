"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { type JSX, useState } from "react";

import { useSession } from "../../../lib/auth/session-provider";
import { getScalarSearchParam } from "../../../lib/navigation/scalar-search-param";
import { webEnv } from "../../../lib/runtime/web-env";
import { DevRoleSwitcher } from "../../role-switcher/role-switcher";
import { DesktopNav } from "../desktop-nav";
import { HeaderPageTitleSlot } from "../header-page-title";
import { MobileNav } from "../mobile-nav";
import { isActiveLink } from "../nav-active";
import { NavBrand } from "../nav-brand";
import type { ActiveNavLink } from "../nav-links/nav-links";
import { buildNavBarModel, type LeadReportNotice, navLinkMark } from "./nav-bar-model";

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

interface NavHeaderProps {
  readonly model: ReturnType<typeof buildNavBarModel>;
  readonly links: readonly ActiveNavLink[];
}

function NavMenu({ model, links }: NavHeaderProps): JSX.Element | null {
  if (model.role === null || model.userName === null) return null;
  return (
    <MobileNav
      links={links}
      role={model.role}
      initials={model.initials}
      userName={model.userName}
      department={model.department}
    />
  );
}

// One calm row: the brand, plain text links and the reader's name that opens the menu.
function QuietHeader({ model, links }: NavHeaderProps): JSX.Element {
  return (
    <header className="app-header-quiet w-full bg-[var(--color-card)]" data-testid="nav-bar">
      <div className="app-header-row">
        <HeaderPageTitleSlot />
        <NavBrand role={model.role} />
        <DesktopNav links={links} />
        <div className="flex min-w-0 items-center justify-end gap-2">
          {model.sessionLoading ? (
            <div className="size-11 rounded-full bg-[var(--color-muted)]/40" aria-hidden="true" />
          ) : (
            webEnv.devRoleSwitcher() && <DevRoleSwitcher />
          )}
          <NavMenu model={model} links={links} />
        </div>
      </div>
    </header>
  );
}

export function NavBar({ leadReportNotice }: NavBarProps = {}): JSX.Element {
  const pathname = usePathname();
  const openedFromStatus = useOpenedFromStatus(pathname);
  const { user, organization, isLoading: sessionLoading } = useSession();
  const feedbackInboxRoles = webEnv.productFeedbackInboxRoles();

  const model = buildNavBarModel({
    user,
    organization,
    sessionLoading,
    productFeedbackInboxEnabled:
      webEnv.productFeedback() && user !== null && feedbackInboxRoles.includes(user.role),
  });
  const links = model.visibleLinks.map((link) => ({
    ...link,
    active: isActiveLink(pathname, link.href, { role: model.role, openedFromStatus }),
    mark: navLinkMark(link, leadReportNotice),
  }));

  return <QuietHeader model={model} links={links} />;
}
