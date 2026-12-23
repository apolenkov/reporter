import { describe, expect, it } from "vitest";

import { translateKnownServerMessage } from "../../../../shared/lib/errors/server-error-message";
import { adminRefusedField } from "./admin-field-refusal";

describe("adminRefusedField", () => {
  it.each([
    ["A user with this email or SAML identity already exists.", "email"],
    ["A reporting group is required for lead, head, and admin users.", "groupId"],
    [
      "This is the last active administrator. Make another user an active administrator first.",
      "role",
    ],
    [
      "The last active reporting group cannot be archived. Create or restore another group first.",
      "archived",
    ],
    ["Detach all leads before moving the activity to another group.", "groupId"],
  ] as const)("finds the field of the translated refusal: %s", (message, field) => {
    for (const locale of ["ru", "en"] as const) {
      const shown = translateKnownServerMessage(message, locale) ?? undefined;
      expect(shown).toBeDefined();
      expect(adminRefusedField(shown, locale)).toBe(field);
    }
  });

  it.each(["Something unexpected", "", undefined])("knows no field for %j", (failure) => {
    expect(adminRefusedField(failure, "ru")).toBeUndefined();
  });
});
