import type { ReportSectionReadModel, Role } from "@weeklyreport/shared";

import type { SessionState } from "../../lib/auth/session-provider";
import { initialsFromParts } from "../../lib/format/user-initials";
import {
  LEAD_REPORT_ROUTE,
  NAV_LINKS,
  type NavLink,
  type NavLinkMark,
} from "./nav-links/nav-links";

/** The data a returned-section mark in the lead menu needs. */
export interface LeadReportNotice {
  readonly returnedCount: number;
}

/** Derives the lead menu notice from the existing active-section read model. */
export function leadReportNoticeFromSection(
  section: ReportSectionReadModel | null | undefined,
): LeadReportNotice | null {
  const returned = section?.reviews.some(
    (review) => review.isCurrent && review.verdict === "changes_requested",
  );
  return returned === true ? { returnedCount: 1 } : null;
}

/** Resolves the typed mark for a link; only the lead report item can carry it. */
export function navLinkMark(
  link: NavLink,
  notice: LeadReportNotice | null | undefined,
): NavLinkMark | undefined {
  if (link.href !== LEAD_REPORT_ROUTE || !notice || notice.returnedCount <= 0) return undefined;
  return { kind: "returned", count: notice.returnedCount };
}

interface NavBarModel {
  readonly role: Role | null;
  readonly visibleLinks: readonly NavLink[];
  readonly initials: string;
  readonly userName: string | null;
  /** Organization and reporting group, empty when neither is known. */
  readonly department: string;
  readonly sessionLoading: boolean;
}

type SessionUser = SessionState["user"];
type SessionOrganization = SessionState["organization"];

interface VisibleSession {
  readonly user: SessionUser;
  readonly organization: SessionOrganization;
  readonly loading: boolean;
}

function resolveVisibleSession(
  user: SessionUser,
  organization: SessionOrganization,
  sessionLoading: boolean,
  hydrated: boolean,
): VisibleSession {
  return {
    user: hydrated ? user : null,
    organization: hydrated ? organization : null,
    loading: sessionLoading || !hydrated,
  };
}

function linksForRole(role: Role | null, productFeedbackInboxEnabled: boolean): readonly NavLink[] {
  return role === null
    ? []
    : NAV_LINKS.filter(
        (link) =>
          link.roles.includes(role) &&
          (link.feature !== "productFeedback" || productFeedbackInboxEnabled),
      );
}

function initialsForUser(user: SessionUser): string {
  if (!user) return "?";
  return initialsFromParts({
    lastName: user.lastName,
    firstName: user.firstName,
    name: user.name,
  });
}

function departmentOf({ organization, user, loading }: VisibleSession): string {
  return [loading ? null : organization?.shortName, user?.reportingGroupName]
    .filter(Boolean)
    .join(" · ");
}

export function buildNavBarModel({
  user,
  organization,
  sessionLoading,
  hydrated,
  productFeedbackInboxEnabled = false,
}: {
  readonly user: SessionState["user"];
  readonly organization: SessionState["organization"];
  readonly sessionLoading: boolean;
  readonly hydrated: boolean;
  readonly productFeedbackInboxEnabled?: boolean;
}): NavBarModel {
  const visible = resolveVisibleSession(user, organization, sessionLoading, hydrated);
  const role: Role | null = visible.user?.role ?? null;

  return {
    role,
    visibleLinks: linksForRole(role, productFeedbackInboxEnabled),
    initials: initialsForUser(visible.user),
    userName: visible.user?.name ?? null,
    department: departmentOf(visible),
    sessionLoading: visible.loading,
  };
}
