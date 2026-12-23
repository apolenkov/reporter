import { omitProperties, type UserSession } from "@weeklyreport/shared";

import type { PrismaService } from "../../infrastructure/prisma/prisma.service.js";
import { hydrateSession } from "../../infrastructure/trpc/trpc-2/trpc.session-hydration.js";
import type { SessionRevocationService } from "../../modules/admin/index.js";
import { readLiveAccess } from "../../modules/auth/index.js";

export interface HumanSessionDeps {
  readonly verifySessionToken: (token: string) => UserSession;
  readonly sessionRevocation: Pick<SessionRevocationService, "isRevoked">;
  readonly prisma: PrismaService;
}

type LiveAccess = NonNullable<Awaited<ReturnType<typeof readLiveAccess>>>;

function verifyTokenOrNull(token: string, deps: HumanSessionDeps): UserSession | null {
  try {
    return deps.verifySessionToken(token);
  } catch {
    return null;
  }
}

// Role and group come from the database, not the JWT, so an admin change
// takes effect on the next request (jwt-session-integrity).
// The JWT's cached group name is dropped with its id.
function withLiveAccess(session: UserSession, live: LiveAccess): UserSession {
  return {
    ...omitProperties(session, ["reportingGroupId", "reportingGroupName"]),
    role: live.role,
    ...(live.reportingGroupId ? { reportingGroupId: live.reportingGroupId } : {}),
    ...(live.reportingGroupName ? { reportingGroupName: live.reportingGroupName } : {}),
    ...(live.reportSectionId ? { activeReportSectionId: live.reportSectionId } : {}),
    ...(live.viewerGroupIds ? { viewerGroupAccess: [...live.viewerGroupIds] } : {}),
  };
}

// Human-only chokepoint (no PDF worker / dev synthetic). Redis revoke fails
// open, Prisma isActive fails closed. Hydration supplies viewerGroupAccess
// (not in JWT). createContext layers PDF/dev fallbacks on top of this.
export async function resolveHumanSession(
  token: string,
  deps: HumanSessionDeps,
): Promise<UserSession | null> {
  const session = verifyTokenOrNull(token, deps);
  if (!session) return null;
  const live = await readLiveAccess(session.userId, deps.prisma, deps.sessionRevocation, {
    activeReportId: session.activeReportSectionId
      ? undefined
      : (session.activeReportId ?? undefined),
    withViewerGroups: true,
  });
  if (!live) return null;
  // The live read already carries the current group name, the user's section
  // and a viewer's group grants, so hydration skips all three.
  return hydrateSession(withLiveAccess(session, live), deps.prisma, { liveResolved: true });
}
