import { type Role, ROLE_HOME_PATH } from "@weeklyreport/shared";
import type { ReactNode } from "react";

import { resolveServerSession } from "../../server/auth/get-server-session";
import { ForbiddenPage } from "./forbidden-page";

// UX-only SSR gate: denied sessions render ForbiddenPage in place; API role
// middleware remains the security boundary. When the session cannot be
// verified (429, network error), the page opens and the client decides.
interface RoleGateProps {
  readonly allowedRoles: readonly Role[];
  readonly children: ReactNode;
}

export async function RoleGate({ allowedRoles, children }: RoleGateProps): Promise<ReactNode> {
  const result = await resolveServerSession();
  if (result.status === "unavailable") return children;
  if (result.status === "authenticated") {
    if (allowedRoles.includes(result.session.role)) return children;
    return (
      <ForbiddenPage requiredRoles={allowedRoles} homeHref={ROLE_HOME_PATH[result.session.role]} />
    );
  }
  return <ForbiddenPage requiredRoles={allowedRoles} homeHref="/" />;
}
