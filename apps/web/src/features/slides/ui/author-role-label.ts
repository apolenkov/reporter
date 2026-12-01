import { type Role, ROLE_LABEL } from "@weeklyreport/shared";

function isRole(role: string): role is Role {
  return Object.hasOwn(ROLE_LABEL, role);
}

/** Visible name of an author's stored role; unknown values pass through. */
export function authorRoleLabel(role: string): string {
  return isRole(role) ? ROLE_LABEL[role] : role;
}
