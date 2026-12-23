import type { AppLocale } from "../../../../i18n/config";
import { translateKnownServerMessage } from "../../../../shared/lib/errors/server-error-message";

export type AdminFieldRefusalField = "email" | "role" | "groupId" | "archived";

const REFUSED_FIELDS: readonly {
  readonly message: string;
  readonly field: AdminFieldRefusalField;
}[] = [
  { message: "A user with this email or SAML identity already exists.", field: "email" },
  { message: "A reporting group is required for lead, head, and admin users.", field: "groupId" },
  {
    message:
      "This is the last active administrator. Make another user an active administrator first.",
    field: "role",
  },
  {
    message:
      "The last active reporting group cannot be archived. Create or restore another group first.",
    field: "archived",
  },
  {
    message: "Detach all leads before moving the activity to another group.",
    field: "groupId",
  },
];

/**
 * The field a refusal belongs to; anything unknown stays above the buttons.
 * A dialog receives the refusal already translated, so the lookup compares translations.
 */
export function adminRefusedField(
  failure: string | undefined,
  locale: AppLocale,
): AdminFieldRefusalField | undefined {
  if (!failure) return undefined;
  return REFUSED_FIELDS.find(
    ({ message }) => translateKnownServerMessage(message, locale) === failure,
  )?.field;
}
