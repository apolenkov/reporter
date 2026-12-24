import type { ReactNode } from "react";
import type { JSX } from "react";

import { AdminTextsProvider } from "../../../i18n/provider";
import { ADMIN_ROUTE_ROLES } from "../../../shared/model/route-role-policy";
import { RoleGate } from "../../../shared/ui/auth-runtime/role-gate";

type Props = Readonly<{ children: ReactNode }>;

export default function AdminLayout({ children }: Props): JSX.Element {
  return (
    <RoleGate allowedRoles={ADMIN_ROUTE_ROLES}>
      <AdminTextsProvider>{children}</AdminTextsProvider>
    </RoleGate>
  );
}
