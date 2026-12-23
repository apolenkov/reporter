import type { AdminUserFormInput } from "../admin-form-inputs";
import type { AdminGroupView, AdminUserView } from "../admin-types/admin-types";

export type UserFormData = AdminUserFormInput;

export function emptyForm(groups: readonly AdminGroupView[]): UserFormData {
  return {
    lastName: "",
    firstName: "",
    middleName: "",
    position: "",
    email: "",
    role: "lead",
    groupId: groups.find((group) => !group.archived)?.id ?? null,
  };
}

export function formFromUser(user: AdminUserView): UserFormData {
  return {
    lastName: user.lastName,
    firstName: user.firstName,
    middleName: user.middleName ?? "",
    position: user.position ?? "",
    email: user.email,
    role: user.role,
    groupId: user.groupId,
  };
}

// One mailbox with a dotted domain; the server has the final say.
const EMAIL_SHAPE = /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/u;

/** Message key for an email that cannot be saved, or null when it looks right. */
export function emailProblem(email: string): "emailRequired" | "emailInvalid" | null {
  const value = email.trim();
  if (value === "") return "emailRequired";
  return EMAIL_SHAPE.test(value) ? null : "emailInvalid";
}
