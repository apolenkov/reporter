import { describe, expect, it } from "vitest";

import { formatAdminMutationError } from "./admin-mutation-error";

const SELF_LOCKOUT =
  "You cannot deactivate, delete, or remove the admin role from your own account. Ask another administrator.";

describe("formatAdminMutationError", () => {
  it.for([
    [
      SELF_LOCKOUT,
      "Could not delete the user",
      "en",
      "Could not delete the user: you cannot delete your own account",
    ],
    [
      SELF_LOCKOUT,
      "Не удалось удалить пользователя",
      "ru",
      "Не удалось удалить пользователя: нельзя удалить самого себя",
    ],
    [
      "Only users with the lead role can be attached to an activity.",
      "Could not attach the reporter",
      "en",
      "Could not attach the reporter: only a user with the reporter role can be attached",
    ],
    [
      "Only users with the lead role can be attached to an activity.",
      "Не удалось привязать лида",
      "ru",
      "Не удалось привязать лида: привязать можно только пользователя с ролью лида",
    ],
    [
      "Cannot attach a lead to an archived activity.",
      "Could not attach the reporter",
      "en",
      "Could not attach the reporter: the activity is archived",
    ],
    [
      "Cannot attach a lead to an archived activity.",
      "Не удалось привязать лида",
      "ru",
      "Не удалось привязать лида: направление в архиве",
    ],
  ] as const)(
    // `for` hands the whole row over as one argument.
    "localizes a known rule refusal in %s (%s)",
    ([message, prefix, locale, expected]) => {
      expect(formatAdminMutationError(prefix, new Error(message), locale)).toBe(expected);
    },
  );

  it("keeps the shared formatter for other errors", () => {
    expect(
      formatAdminMutationError("Could not delete the user", new Error("Server refused"), "en"),
    ).toBe("Could not delete the user: Something went wrong. Try again.");
  });
});
