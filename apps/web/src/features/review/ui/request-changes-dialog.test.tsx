// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { REVIEW_COMMENT_MAX_LENGTH, reviewVerdictInputSchema } from "@weeklyreport/shared";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

import { createTranslatorFor } from "../../../i18n/translate";
import { TRPCProxyContext } from "../../../shared/lib/trpc/trpc-context";
import { expectDefined } from "../../../test-utils/expect-defined.js";
import { createMockTRPC } from "../../../test-utils/mock-trpc";
import { RequestChangesDialog } from "./request-changes-dialog";

const SECTION = "11111111-1111-4111-8111-111111111111";

function setup() {
  const onClose = vi.fn<() => void>();
  const onRequested = vi.fn<(result: unknown) => void>();
  const { proxy, captured } = createMockTRPC([{ path: ["review", "verdict"], mutation: true }]);
  const client = new QueryClient({
    defaultOptions: { mutations: { retry: false } },
  });
  const wrapper = ({ children }: { readonly children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <TRPCProxyContext.Provider value={proxy}>{children}</TRPCProxyContext.Provider>
    </QueryClientProvider>
  );
  render(
    <RequestChangesDialog
      reportSectionId={SECTION}
      version={3}
      subjectName="Ada"
      onClose={onClose}
      onRequested={onRequested}
    />,
    { wrapper },
  );
  const mutationFn = expectDefined(captured["review.verdict"]).mutationFn;
  return { onClose, onRequested, mutationFn };
}

const submitButton = () => screen.getByRole("button", { name: /Request changes|Requesting/u });

describe("RequestChangesDialog", () => {
  it("keeps its form in a viewport-bounded window with actions outside the scrolling body", () => {
    setup();
    const dialog = screen.getByRole("dialog");
    const body = dialog.querySelector('[data-slot="dialog-body"]');
    expect(dialog).toHaveClass("max-h-[calc(100dvh-2rem)]");
    expect(body).toHaveClass("overflow-y-auto");
    expect(body).not.toContainElement(submitButton());
    expect(dialog).toContainElement(submitButton());
    expect(body).toContainElement(screen.getByLabelText("Reason for the reporter"));
  });

  it("opens with focus on the reason, marked as required", () => {
    setup();
    expect(screen.getByLabelText("Reason for the reporter")).toHaveFocus();
    expect(screen.getByText("Reason for the reporter")).toHaveClass("after:content-['_*'_/_'']");
  });

  it("blocks an empty reason with a field error while the hint stays described", async () => {
    const { mutationFn } = setup();
    const field = screen.getByLabelText("Reason for the reporter");
    await userEvent.type(field, " ".repeat(3));
    await userEvent.click(submitButton());
    expect(await screen.findByRole("alert")).toHaveTextContent("Enter a reason for the reporter.");
    expect(field).toBeInvalid();
    expect(field).toHaveFocus();
    // The explanatory hint persists next to the error.
    expect(
      screen.getByText("The reporter will see the note when they open the report themselves."),
    ).toBeVisible();
    expect(field).toHaveAccessibleDescription(
      "The reporter will see the note when they open the report themselves. Enter a reason for the reporter. 0 / 2000",
    );
    expect(mutationFn).not.toHaveBeenCalled();
  });

  it("sends the trimmed reason with the version, then reports and closes", async () => {
    const { mutationFn, onRequested, onClose } = setup();
    const result = {
      verdict: "changes_requested",
      judgedVersion: 3,
      unsubmitted: true,
    };
    mutationFn.mockResolvedValue(result);
    await userEvent.type(screen.getByLabelText("Reason for the reporter"), "  Add a risk owner.  ");
    await userEvent.click(submitButton());
    await waitFor(() => {
      expect(onRequested).toHaveBeenCalledWith(result);
    });
    expect(mutationFn.mock.calls[0]?.[0]).toEqual({
      reportSectionId: SECTION,
      verdict: "changes_requested",
      version: 3,
      comment: "Add a risk owner.",
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("keeps the hint and a valid field when the server rejects the request", async () => {
    const { mutationFn, onClose } = setup();
    mutationFn.mockRejectedValue(new Error("The section changed."));
    const field = screen.getByLabelText("Reason for the reporter");
    await userEvent.type(field, "Fix X");
    await userEvent.click(submitButton());
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Раздел изменили в другом месте. Обновите страницу и повторите.",
    );
    expect(field).toHaveValue("Fix X");
    // A request/version rejection is not a bad field value, so the reason
    // stays valid and the hint keeps its context.
    expect(field).toBeValid();
    expect(
      screen.getByText("The reporter will see the note when they open the report themselves."),
    ).toBeVisible();
    expect(field).toHaveAccessibleDescription(
      "The reporter will see the note when they open the report themselves. Раздел изменили в другом месте. Обновите страницу и повторите. 5 / 2000",
    );
    expect(onClose).not.toHaveBeenCalled();
  });

  it("closes on Cancel without mutating", async () => {
    const { mutationFn, onClose } = setup();
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(mutationFn).not.toHaveBeenCalled();
  });

  it("asks before Cancel, Escape or a backdrop click drops a typed reason", async () => {
    const user = userEvent.setup();
    const { onClose } = setup();
    const field = screen.getByLabelText("Reason for the reporter");
    await user.type(field, "Needs an owner");
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    const confirmation = await screen.findByRole("alertdialog", { name: "Discard changes?" });
    expect(onClose).not.toHaveBeenCalled();
    await user.click(within(confirmation).getByRole("button", { name: "Keep editing" }));
    expect(field).toHaveValue("Needs an owner");

    field.focus();
    await user.keyboard("{Escape}");
    const escapeConfirmation = await screen.findByRole("alertdialog", {
      name: "Discard changes?",
    });
    await user.click(within(escapeConfirmation).getByRole("button", { name: "Keep editing" }));

    await user.click(screen.getByTestId("request-changes-dialog"));
    const backdropConfirmation = await screen.findByRole("alertdialog", {
      name: "Discard changes?",
    });
    await user.click(within(backdropConfirmation).getByRole("button", { name: "Discard" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("disables submit while pending and ignores a second submit", async () => {
    const { mutationFn } = setup();
    mutationFn.mockReturnValue(new Promise(() => undefined));
    await userEvent.type(screen.getByLabelText("Reason for the reporter"), "Fix X");
    await userEvent.click(submitButton());
    await waitFor(() => {
      expect(submitButton()).toBeDisabled();
    });
    fireEvent.submit(screen.getByLabelText("Reason for the reporter"));
    expect(mutationFn).toHaveBeenCalledTimes(1);
  });

  it("links the hint and counter to the field and counts trimmed text", async () => {
    setup();
    const field = screen.getByLabelText("Reason for the reporter");
    await userEvent.type(field, "  ab  ");
    expect(field).toHaveAccessibleDescription(
      "The reporter will see the note when they open the report themselves. 2 / 2000",
    );
  });

  it.each([
    ["ordinary boundary", "a".repeat(REVIEW_COMMENT_MAX_LENGTH)],
    ["padded boundary", `  ${"a".repeat(REVIEW_COMMENT_MAX_LENGTH - 2)}  `],
    ["non-BMP boundary", "😀".repeat(REVIEW_COMMENT_MAX_LENGTH)],
  ])("accepts the canonical %s without a raw input cap", async (_name, reason) => {
    const user = userEvent.setup();
    const { mutationFn, onClose } = setup();
    const command = reviewVerdictInputSchema.parse({
      reportSectionId: SECTION,
      verdict: "changes_requested",
      version: 3,
      comment: reason,
    });
    mutationFn.mockResolvedValue({
      verdict: "changes_requested",
      judgedVersion: 3,
      unsubmitted: true,
    });
    const field = screen.getByLabelText("Reason for the reporter");
    expect(field).not.toHaveAttribute("maxlength");
    await user.click(field);
    await user.paste(reason);
    expect(field).toHaveValue(reason);
    expect(field).toHaveAccessibleDescription(
      `The reporter will see the note when they open the report themselves. ${Array.from(reason.trim()).length} / ${REVIEW_COMMENT_MAX_LENGTH}`,
    );
    await user.click(submitButton());
    await waitFor(() => {
      expect(onClose).toHaveBeenCalledTimes(1);
    });
    expect(mutationFn).toHaveBeenCalledExactlyOnceWith(command, expect.anything());
  });

  it.each(["a", "😀"])(
    "retains over-limit %s input with an actionable error until correction",
    async (character) => {
      const user = userEvent.setup();
      const { mutationFn, onClose } = setup();
      const reason = `  ${character.repeat(REVIEW_COMMENT_MAX_LENGTH + 1)}  `;
      const command = {
        reportSectionId: SECTION,
        verdict: "changes_requested",
        version: 3,
        comment: reason,
      };
      expect(reviewVerdictInputSchema.safeParse(command).success).toBe(false);
      const field = screen.getByLabelText("Reason for the reporter");
      await user.click(field);
      await user.paste(reason);
      await user.click(submitButton());
      const error = createTranslatorFor("en", "leadErrors")("verdict.requestChangesOverLimit", {
        max: REVIEW_COMMENT_MAX_LENGTH,
      });
      expect(await screen.findByRole("alert")).toHaveTextContent(error);
      expect(field).toHaveAccessibleDescription(
        `The reporter will see the note when they open the report themselves. ${error} ${REVIEW_COMMENT_MAX_LENGTH + 1} / ${REVIEW_COMMENT_MAX_LENGTH}`,
      );
      expect(field).toBeInvalid();
      expect(field).toHaveValue(reason);
      expect(mutationFn).not.toHaveBeenCalled();
      expect(onClose).not.toHaveBeenCalled();

      const corrected = `  ${character.repeat(REVIEW_COMMENT_MAX_LENGTH)}  `;
      await user.clear(field);
      await user.paste(corrected);
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      expect(field).toHaveAttribute("aria-invalid", "false");
      expect(field).toHaveValue(corrected);
      expect(field).toHaveAccessibleDescription(
        `The reporter will see the note when they open the report themselves. ${REVIEW_COMMENT_MAX_LENGTH} / ${REVIEW_COMMENT_MAX_LENGTH}`,
      );
      mutationFn.mockResolvedValue({
        verdict: "changes_requested",
        judgedVersion: 3,
        unsubmitted: true,
      });
      await user.click(submitButton());
      await waitFor(() => {
        expect(onClose).toHaveBeenCalledTimes(1);
      });
      expect(mutationFn).toHaveBeenCalledExactlyOnceWith(
        reviewVerdictInputSchema.parse({ ...command, comment: corrected }),
        expect.anything(),
      );
    },
  );

  it("counts a schema-valid non-BMP reason", async () => {
    const user = userEvent.setup();
    const { mutationFn, onRequested } = setup();
    const reason = "😀".repeat(500);
    const command = reviewVerdictInputSchema.parse({
      reportSectionId: SECTION,
      verdict: "changes_requested",
      version: 3,
      comment: reason,
    });
    const result = {
      verdict: "changes_requested",
      judgedVersion: 3,
      unsubmitted: true,
    };
    mutationFn.mockResolvedValue(result);
    const field = screen.getByLabelText("Reason for the reporter");
    expect(field).not.toHaveAttribute("maxlength");
    await user.click(field);
    await user.paste(reason);
    expect(field).toHaveValue(reason);
    expect(field).toHaveAccessibleDescription(
      "The reporter will see the note when they open the report themselves. 500 / 2000",
    );
    await user.click(submitButton());
    await waitFor(() => {
      expect(onRequested).toHaveBeenCalledExactlyOnceWith(result);
    });
    expect(mutationFn).toHaveBeenCalledExactlyOnceWith(command, expect.anything());
  });
});
