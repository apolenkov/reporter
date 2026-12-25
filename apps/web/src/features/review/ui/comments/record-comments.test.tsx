// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";

import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { REVIEW_COMMENT_MAX_LENGTH, reviewCommentInputSchema } from "@weeklyreport/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { RecordComments } from "./record-comments";
import { OWN_COMMENT, renderWithClient, REVIEWER_ID } from "./record-comments.fixtures";

const mutationCalls = {
  comment: [] as unknown[],
  deleteComment: [] as unknown[],
  commentError: null as Error | null,
  deleteError: null as Error | null,
  deletePending: null as Promise<unknown> | null,
  commentPending: null as Promise<unknown> | null,
};

vi.mock("../../../../shared/lib/query/cache-keys", () => ({
  invalidateReview: vi.fn(),
}));

vi.mock("../../../../shared/lib/trpc/trpc-context", () => ({
  useTRPC: () => ({
    review: {
      comment: {
        mutationOptions: (options: Record<string, unknown>) => ({
          ...options,
          mutationFn: (input: unknown) => {
            mutationCalls.comment.push(input);
            if (mutationCalls.commentPending != null) {
              return mutationCalls.commentPending;
            }
            if (mutationCalls.commentError) {
              return Promise.reject(mutationCalls.commentError);
            }
            return Promise.resolve({});
          },
        }),
      },
      deleteComment: {
        mutationOptions: (options: Record<string, unknown>) => ({
          ...options,
          mutationFn: (input: unknown) => {
            mutationCalls.deleteComment.push(input);
            if (mutationCalls.deletePending != null) {
              return mutationCalls.deletePending;
            }
            if (mutationCalls.deleteError) {
              return Promise.reject(mutationCalls.deleteError);
            }
            return Promise.resolve({});
          },
        }),
      },
    },
  }),
}));

beforeEach(() => {
  mutationCalls.comment.length = 0;
  mutationCalls.deleteComment.length = 0;
  mutationCalls.commentError = null;
  mutationCalls.deleteError = null;
  mutationCalls.deletePending = null;
  mutationCalls.commentPending = null;
});

afterEach(() => {
  vi.restoreAllMocks();
});

function renderComments() {
  return renderWithClient(
    <RecordComments
      anchor={{ itemId: "11111111-1111-4111-8111-111111111111" }}
      comments={[OWN_COMMENT]}
      canReview
      currentUserId={REVIEWER_ID}
      isAdmin={false}
      onMutated={vi.fn()}
    />,
  );
}

describe("RecordComments — mutation success", () => {
  it("names each composer after its record when a subject is given", () => {
    renderWithClient(
      <>
        <RecordComments
          anchor={{ itemId: "11111111-1111-4111-8111-111111111111" }}
          comments={[]}
          canReview
          currentUserId={REVIEWER_ID}
          isAdmin={false}
          subject="Ship the billing export"
          onMutated={vi.fn()}
        />
        <RecordComments
          anchor={{ riskId: "55555555-5555-4555-8555-555555555555" }}
          comments={[]}
          canReview
          currentUserId={REVIEWER_ID}
          isAdmin={false}
          subject={"Vendor delay ".repeat(10)}
          onMutated={vi.fn()}
        />
      </>,
    );

    expect(
      screen.getByRole("textbox", {
        name: "Add a review comment on Ship the billing export",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("textbox", {
        name: /^Add a review comment on Vendor delay .+…$/u,
      }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: "Add a review comment" })).toBeNull();
    expect(
      screen.getByRole("button", {
        name: "Comment on Ship the billing export",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /^Comment on Vendor delay .+…$/u }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Comment" })).toBeNull();
  });

  it("scopes character descriptions to each rendered composer", () => {
    renderWithClient(
      <>
        <RecordComments
          anchor={{ itemId: "11111111-1111-4111-8111-111111111111" }}
          comments={[]}
          canReview
          currentUserId={REVIEWER_ID}
          isAdmin={false}
          onMutated={vi.fn()}
        />
        <RecordComments
          anchor={{ riskId: "55555555-5555-4555-8555-555555555555" }}
          comments={[]}
          canReview
          currentUserId={REVIEWER_ID}
          isAdmin={false}
          onMutated={vi.fn()}
        />
      </>,
    );
    const [first, second] = screen.getAllByRole("textbox", {
      name: "Add a review comment",
    });
    if (!first || !second) throw new Error("Expected two comment composers");

    fireEvent.change(first, { target: { value: "Short" } });
    fireEvent.change(second, {
      target: { value: "A".repeat(REVIEW_COMMENT_MAX_LENGTH + 1) },
    });

    const firstDescriptionIds = first.getAttribute("aria-describedby");
    const secondDescriptionIds = second.getAttribute("aria-describedby");
    if (firstDescriptionIds === null || secondDescriptionIds === null) {
      throw new Error("Expected associated composer descriptions");
    }
    expect(firstDescriptionIds).not.toBe(secondDescriptionIds);
    expect(first).toHaveAccessibleDescription("5 / 2000");
    expect(second).toHaveAccessibleDescription(
      "2001 / 2000 Comment must be 2000 characters or fewer.",
    );
    for (const id of `${firstDescriptionIds} ${secondDescriptionIds}`.split(" ")) {
      expect(document.getElementById(id)).not.toBeNull();
    }
  });

  it.each([
    ["empty", "", 0],
    ["ordinary whitespace", " ".repeat(3), 0],
    ["zero-width space", "\u200B", 1],
    ["zero-width non-joiner", "\u200C", 1],
    ["zero-width joiner", "\u200D", 1],
    ["unsupported draft within the code-point budget", `${"😀".repeat(1000)}\u0000`, 1001],
  ] as const)(
    "retains and locally rejects an invalid draft: %s",
    // Table-driven case: the callback arguments follow the case-tuple positions.
    (_label, draftValue, characterCount) => {
      renderComments();
      const draft = screen.getByRole("textbox", {
        name: "Add a review comment",
      });
      fireEvent.change(draft, { target: { value: draftValue } });
      const form = draft.closest("form");
      if (form === null) throw new Error("Expected comment form");
      fireEvent.submit(form);

      expect(draft).toHaveValue(draftValue);
      expect(draft).toHaveAttribute("aria-invalid", "true");
      expect(draft).toHaveAccessibleDescription(
        `${characterCount} / ${REVIEW_COMMENT_MAX_LENGTH} Comment must contain visible characters.`,
      );
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Comment must contain visible characters.",
      );
      expect(screen.getByRole("button", { name: "Comment" })).toBeDisabled();
      expect(mutationCalls.comment).toHaveLength(0);
    },
  );

  it.each([1, REVIEW_COMMENT_MAX_LENGTH])(
    "submits exactly %i visible characters with the valid anchor",
    async (length) => {
      renderComments();
      const boundary = "A".repeat(length);
      const draft = screen.getByRole("textbox", {
        name: "Add a review comment",
      });
      fireEvent.change(draft, { target: { value: boundary } });
      fireEvent.click(screen.getByRole("button", { name: "Comment" }));

      await waitFor(() => {
        expect(mutationCalls.comment).toEqual([
          {
            itemId: "11111111-1111-4111-8111-111111111111",
            text: boundary,
          },
        ]);
      });
    },
  );

  it("keeps 2,001 pasted characters and blocks mutation locally", () => {
    renderComments();
    const overLimit = "A".repeat(REVIEW_COMMENT_MAX_LENGTH + 1);
    const draft = screen.getByRole("textbox", {
      name: "Add a review comment",
    });
    fireEvent.change(draft, { target: { value: overLimit } });

    expect(draft).toHaveValue(overLimit);
    expect(draft).toHaveAttribute("aria-invalid", "true");
    expect(draft).toHaveAccessibleDescription(
      `${REVIEW_COMMENT_MAX_LENGTH + 1} / ${REVIEW_COMMENT_MAX_LENGTH} Comment must be ${REVIEW_COMMENT_MAX_LENGTH} characters or fewer.`,
    );
    expect(screen.getByRole("button", { name: "Comment" })).toBeDisabled();
    expect(mutationCalls.comment).toHaveLength(0);
  });

  // The composer must validate and count the text it
  // actually submits; surrounding whitespace is not part of the comment.
  it("validates and submits the trimmed draft value", async () => {
    renderComments();
    const draft = screen.getByRole("textbox", {
      name: "Add a review comment",
    });
    const comment = "A".repeat(REVIEW_COMMENT_MAX_LENGTH);
    fireEvent.change(draft, { target: { value: `  ${comment}  ` } });

    expect(draft).toHaveAttribute("aria-invalid", "false");
    expect(draft).toHaveAccessibleDescription(
      `${REVIEW_COMMENT_MAX_LENGTH} / ${REVIEW_COMMENT_MAX_LENGTH}`,
    );
    fireEvent.click(screen.getByRole("button", { name: "Comment" }));

    await waitFor(() => {
      expect(mutationCalls.comment).toEqual([
        {
          itemId: "11111111-1111-4111-8111-111111111111",
          text: comment,
        },
      ]);
    });
  });

  it("counts the submitted characters without surrounding whitespace", () => {
    renderComments();
    const draft = screen.getByRole("textbox", {
      name: "Add a review comment",
    });
    fireEvent.change(draft, { target: { value: "  Looks fine  " } });

    expect(draft).toHaveValue("  Looks fine  ");
    expect(draft).toHaveAccessibleDescription(`10 / ${REVIEW_COMMENT_MAX_LENGTH}`);
  });

  it.each([
    ["non-BMP", "😀".repeat(2000)],
    ["combining sequences", "e\u0301".repeat(1000)],
    // Table-driven case: the callback arguments follow the case-tuple positions.
  ])("counts and submits a schema-valid 2,000-point %s comment", async (_name, boundary) => {
    const user = userEvent.setup();
    const command = reviewCommentInputSchema.parse({
      itemId: "11111111-1111-4111-8111-111111111111",
      text: boundary,
    });
    renderComments();
    const draft = screen.getByRole("textbox", {
      name: "Add a review comment",
    });
    await user.click(draft);
    await user.paste(boundary);
    expect(draft).toHaveValue(boundary);
    expect(draft).toHaveAccessibleDescription("2000 / 2000");
    expect(draft).toHaveAttribute("aria-invalid", "false");
    await user.click(screen.getByRole("button", { name: "Comment" }));
    await waitFor(() => {
      expect(mutationCalls.comment).toEqual([command]);
    });
  });

  it("retains a 2,001-point non-BMP draft and submits only after correction", async () => {
    const user = userEvent.setup();
    const overLimit = "😀".repeat(2001);
    const boundary = "😀".repeat(2000);
    expect(
      reviewCommentInputSchema.safeParse({
        itemId: "11111111-1111-4111-8111-111111111111",
        text: overLimit,
      }).success,
    ).toBe(false);
    renderComments();
    const draft = screen.getByRole("textbox", { name: "Add a review comment" });
    const submit = screen.getByRole("button", { name: "Comment" });
    await user.click(draft);
    await user.paste(overLimit);
    expect(draft).toHaveValue(overLimit);
    expect(draft).not.toHaveAttribute("maxlength");
    expect(draft).toHaveAccessibleDescription(
      "2001 / 2000 Comment must be 2000 characters or fewer.",
    );
    expect(submit).toBeDisabled();
    expect(mutationCalls.comment).toHaveLength(0);
    await user.clear(draft);
    await user.paste(boundary);
    expect(submit).toBeEnabled();
    await user.click(submit);
    await waitFor(() => {
      expect(mutationCalls.comment).toEqual([
        reviewCommentInputSchema.parse({
          itemId: "11111111-1111-4111-8111-111111111111",
          text: boundary,
        }),
      ]);
    });
  });

  it("submits once after an over-limit draft is corrected to 2,000 characters", async () => {
    const user = userEvent.setup();
    renderComments();
    const overLimit = "A".repeat(REVIEW_COMMENT_MAX_LENGTH + 1);
    const atLimit = overLimit.slice(0, REVIEW_COMMENT_MAX_LENGTH);
    const draft = screen.getByRole("textbox", {
      name: "Add a review comment",
    });
    const submit = screen.getByRole("button", { name: "Comment" });

    fireEvent.change(draft, { target: { value: overLimit } });
    expect(submit).toBeDisabled();
    expect(mutationCalls.comment).toHaveLength(0);

    await user.click(draft);
    await user.keyboard("{End}{Backspace}{Tab}");
    expect(submit).toBeEnabled();
    expect(submit).toHaveFocus();
    await user.keyboard("{Enter}");

    await waitFor(() => {
      expect(mutationCalls.comment).toEqual([
        {
          itemId: "11111111-1111-4111-8111-111111111111",
          text: atLimit,
        },
      ]);
    });
  });

  it("does not render serialized validation details from the server", async () => {
    mutationCalls.commentError = new Error('[{"code":"too_big","maximum":2000,"path":["text"]}]');
    renderComments();
    const draft = screen.getByRole("textbox", {
      name: "Add a review comment",
    });
    fireEvent.change(draft, { target: { value: "Keep this draft" } });
    fireEvent.click(screen.getByRole("button", { name: "Comment" }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Comment could not be saved. Check its content and try again.",
      );
      expect(screen.getByRole("alert")).not.toHaveTextContent("too_big");
      expect(draft).toHaveValue("Keep this draft");
    });
  });

  it("clears the draft and reports a successful add", async () => {
    const onMutated = vi.fn();
    renderWithClient(
      <RecordComments
        anchor={{ itemId: "11111111-1111-4111-8111-111111111111" }}
        comments={[OWN_COMMENT]}
        canReview
        currentUserId={REVIEWER_ID}
        isAdmin={false}
        onMutated={onMutated}
      />,
    );

    const draft = screen.getByRole("textbox", {
      name: "Add a review comment",
    });
    fireEvent.change(draft, { target: { value: "Ready to publish." } });
    fireEvent.click(screen.getByRole("button", { name: "Comment" }));

    await waitFor(() => {
      expect(onMutated).toHaveBeenCalledTimes(1);
      expect(draft).toHaveValue("");
      expect(screen.getByRole("status")).toHaveTextContent("Comment added.");
      expect(mutationCalls.comment).toEqual([
        {
          itemId: "11111111-1111-4111-8111-111111111111",
          text: "Ready to publish.",
        },
      ]);
    });
  });

  it("fires the comment mutation once for two same-tick submits", async () => {
    let resolveComment!: () => void;
    const commentPending = new Promise<void>((resolve) => {
      resolveComment = resolve;
    });
    mutationCalls.commentPending = commentPending;
    renderComments();

    const draft = screen.getByRole("textbox", {
      name: "Add a review comment",
    });
    fireEvent.change(draft, { target: { value: "Same-tick test comment" } });

    const submit = screen.getByRole("button", { name: "Comment" });
    const form = submit.closest("form");
    expect(form).not.toBeNull();
    if (form) {
      act(() => {
        form.requestSubmit();
        form.requestSubmit();
      });
    }

    await waitFor(() => {
      expect(mutationCalls.comment.length).toBeGreaterThanOrEqual(1);
    });
    expect(mutationCalls.comment).toEqual([
      {
        itemId: "11111111-1111-4111-8111-111111111111",
        text: "Same-tick test comment",
      },
    ]);

    resolveComment();
    await waitFor(() => {
      expect(draft).toHaveValue("");
    });
  });

  it("keeps draft text while submit is pending and clears it after success", async () => {
    const commentPending = Promise.withResolvers<unknown>();
    mutationCalls.commentPending = commentPending.promise;
    const user = userEvent.setup();
    renderComments();

    const draft = screen.getByRole("textbox", {
      name: "Add a review comment",
    });
    await user.type(draft, "Alpha");
    await user.click(screen.getByRole("button", { name: "Comment" }));

    expect(draft).toBeDisabled();
    expect(screen.getByRole("button", { name: "Adding…" })).toBeInTheDocument();

    await user.type(draft, "Beta");
    expect(draft).toHaveValue("Alpha");

    commentPending.resolve({});

    await waitFor(() => {
      expect(mutationCalls.comment).toHaveLength(1);
      expect(mutationCalls.comment).toEqual([
        {
          itemId: "11111111-1111-4111-8111-111111111111",
          text: "Alpha",
        },
      ]);
      expect(screen.getByRole("status")).toHaveTextContent("Comment added.");
      expect(draft).toHaveValue("");
      expect(draft).not.toBeDisabled();
    });
  });
});
