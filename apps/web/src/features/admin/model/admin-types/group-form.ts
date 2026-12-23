import type { AdminGroupView } from "./admin-types";

export interface GroupFormData {
  readonly name: string;
  readonly description: string;
  readonly headUserId: string; // empty string = no leader
  readonly archived: boolean;
  // Products whose attachment differs from the server, by product id: true
  // attaches on save, false detaches. A product back in its saved state leaves.
  readonly productChanges: Readonly<Record<string, boolean>>;
}

export const EMPTY_GROUP_FORM: GroupFormData = {
  name: "",
  description: "",
  headUserId: "",
  archived: false,
  productChanges: {},
};

export function formFromGroup(group: AdminGroupView): GroupFormData {
  return {
    name: group.name,
    description: group.description ?? "",
    headUserId: group.headUserId ?? "",
    archived: group.archived,
    productChanges: {},
  };
}

export function changeGroupProduct(
  form: GroupFormData,
  productId: string,
  next: { readonly attached: boolean; readonly savedAttached: boolean },
): GroupFormData {
  const others = Object.fromEntries(
    Object.entries(form.productChanges).filter(([id]) => id !== productId),
  );
  return {
    ...form,
    productChanges:
      next.attached === next.savedAttached ? others : { ...others, [productId]: next.attached },
  };
}
