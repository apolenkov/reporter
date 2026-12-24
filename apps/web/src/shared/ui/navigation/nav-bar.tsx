"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { type JSX, useState } from "react";

import { useSession } from "../../lib/auth/session-provider";
import { getScalarSearchParam } from "../../lib/navigation/scalar-search-param";
import { webEnv } from "../../lib/runtime/web-env";
import { DesktopNav } from "./desktop-nav";
import { MobileNav } from "./mobile-nav";
import { isActiveLink } from "./nav-active";
import { buildNavBarModel, type LeadReportNotice, navLinkMark } from "./nav-bar-model";
import { NavBrand } from "./nav-brand";
import type { ActiveNavLink } from "./nav-links/nav-links";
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
  readonly appearance?: "default" | "quiet" | undefined;
}

interface NavHeaderProps {
  readonly model: ReturnType<typeof buildNavBarModel>;
  readonly links: readonly ActiveNavLink[];
}

function NavMenu({
  model,
  links,
  appearance,
}: NavHeaderProps & { readonly appearance: "default" | "quiet" }): JSX.Element | null {
  if (model.role === null || model.userName === null) return null;
  return (
    <MobileNav
      links={links}
      role={model.role}
      initials={model.initials}
      userName={model.userName}
      department={model.department}
      appearance={appearance}
    />
  );
}

// One calm row: the brand, plain text links and the lead's name that opens the menu.
function QuietHeader({ model, links }: NavHeaderProps): JSX.Element {
  return (
    <header
      className="w-full border-b border-[var(--color-border)] bg-[var(--color-card)]"
      data-testid="nav-bar"
    >
      <div className="mx-auto flex min-h-14 max-w-7xl items-center gap-x-6 px-4 sm:px-6 lg:px-8">
        <NavBrand
          role={model.role}
          userName={model.userName}
          department={model.department}
          sessionLoading={model.sessionLoading}
          appearance="quiet"
        />
        <DesktopNav links={links} appearance="quiet" />
        <div className="ml-auto flex min-w-0 items-center justify-end gap-2">
          <NavRightRail
            sessionLoading={model.sessionLoading}
            hasUser={model.userName !== null}
            menu={<NavMenu model={model} links={links} appearance="quiet" />}
            appearance="quiet"
          />
        </div>
      </div>
    </header>
  );
}

function DefaultHeader({ model, links }: NavHeaderProps): JSX.Element {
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
          menu={<NavMenu model={model} links={links} appearance="default" />}
        />
      </div>

      {/* Teal bottom accent — 3px tealA, rounded top corners. */}
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="h-0.75 rounded-t bg-[var(--color-brand-accent)]" data-testid="nav-accent" />
      </div>
    </header>
  );
}

export function NavBar({
  leadReportNotice,
  appearance = "default",
}: NavBarProps = {}): JSX.Element {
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

  const Header = appearance === "quiet" ? QuietHeader : DefaultHeader;

  return <Header model={model} links={links} />;
}
