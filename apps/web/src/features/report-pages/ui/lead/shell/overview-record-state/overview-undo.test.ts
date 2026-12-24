import { TRPCClientError } from "@trpc/client";
import { UNDO_REVIEW_COMMENTS_MESSAGE } from "@weeklyreport/shared";
import { describe, expect, it } from "vitest";

import { mutationErrorMessage } from "../../../../../../shared/lib/errors/mutation-error-message";
import { LeadFormWriteError } from "../../../../../report-sections/model/lead-form/lead-form-write-port/lead-form-write-port";
import { undoFailureMessage, undoRefusal } from "./overview-undo";
const clear = { saving: false, editing: false, reply: false, changed: false };
describe.each(["record", "next step", "risk", "decision"])("Undo after deleting a %s", () => {
  it.each([
    ["saving", "Still saving. Try Undo in a moment."],
    ["editing", "Cannot undo while the editor is open. Save or discard the changes first."],
    ["reply", "Can’t undo while its discussion has an unsent reply. Send or clear it first."],
    ["changed", "Can’t undo: this work changed after that."],
  ] as const)("refuses %s", (guard, message) => {
    expect(undoRefusal({ ...clear, [guard]: true })).toBe(message);
  });
  it("permits an unchanged confirmed object", () => {
    expect(undoRefusal(clear)).toBeNull();
  });
});

describe("Undo of an answer or move", () => {
  it.each([
    ["editing", "Cannot undo while this item is being edited. Save or discard the changes first."],
    [
      "reply",
      "Can’t undo while a reply is being written in its discussion. Send or clear it first.",
    ],
    ["changed", "Can’t undo: this item changed after that."],
  ] as const)("explains %s without applying the inverse", (guard, message) => {
    expect(
      undoRefusal({
        ...clear,
        [guard]: true,
        ownEditor: guard === "editing",
        deletion: false,
      }),
    ).toBe(message);
  });
  it("checks the return destination before restoring an occurrence", () => {
    expect(undoRefusal({ ...clear, changed: true, occupied: "current" })).toBe(
      "Can’t undo: This week already has this item.",
    );
  });
});

it("explains a review-comment refusal and leaves other failures unconfirmed", () => {
  const refusal = "Can’t undo: the record has review comments.";
  expect(undoFailureMessage(new Error(refusal))).toBe(refusal);
  expect(undoFailureMessage(new Error("Failed to fetch"))).toBe("Undo was not confirmed.");
});

it("keeps the review-comment refusal in Russian through the write port", () => {
  const server = new TRPCClientError<never>(UNDO_REVIEW_COMMENTS_MESSAGE);
  const portError = new LeadFormWriteError(
    "restriction",
    mutationErrorMessage(server, "Не удалось отменить"),
    { cause: server },
  );

  expect(portError.message).toBe("Нельзя отменить: у записи есть комментарии руководителя.");
  expect(undoFailureMessage(portError, "ru")).toBe(
    "Нельзя отменить: у записи есть комментарии руководителя.",
  );
});
