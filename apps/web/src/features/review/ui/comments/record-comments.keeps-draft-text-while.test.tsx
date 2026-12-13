// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  type RecordCommentView,
  REVIEW_COMMENT_MAX_LENGTH,
} from "@weeklyreport/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { RecordComments } from "./record-comments";
import {
  OTHER_COMMENT,
  OWN_COMMENT,
  renderWithClient,
  REVIEWER_ID,
} from "./record-comments.fixtures";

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
  it("keeps draft text while pending and retains it after add failure", async () => {
    const commentPending = Promise.withResolvers<unknown>();
    mutationCalls.commentPending = commentPending.promise;
    mutationCalls.commentError = new Error("Comment could not be saved");
    const user = userEvent.setup();
    renderComments();

    const draft = screen.getByRole("textbox", {
      name: "Add a review comment",
    });
    await user.type(draft, "Alpha");
    await user.click(screen.getByRole("button", { name: "Comment" }));

    expect(draft).toBeDisabled();
    await user.type(draft, "Beta");
    expect(draft).toHaveValue("Alpha");

    commentPending.reject(mutationCalls.commentError);

    await waitFor(() => {
      expect(mutationCalls.comment).toHaveLength(1);
      expect(mutationCalls.comment).toEqual([
        {
          itemId: "11111111-1111-4111-8111-111111111111",
          text: "Alpha",
        },
      ]);
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Comment could not be saved",
      );
      expect(draft).toHaveValue("Alpha");
      expect(draft).not.toBeDisabled();
    });
  });

  it("reports a successful delete", async () => {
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

    fireEvent.click(
      screen.getByRole("button", { name: /Delete comment by Head Reviewer/ }),
    );
    const dialog = screen.getByRole("alertdialog", {
      name: "Delete review comment?",
    });
    expect(dialog).toHaveTextContent(OWN_COMMENT.text);
    expect(within(dialog).getByText("Head Reviewer")).toBeVisible();
    expect(
      within(dialog).getAllByText("This action cannot be undone."),
    ).toHaveLength(1);
    fireEvent.click(within(dialog).getByRole("button", { name: "Delete" }));

    await waitFor(() => {
      expect(onMutated).toHaveBeenCalledTimes(1);
      expect(screen.getByRole("status")).toHaveTextContent("Comment deleted.");
      expect(mutationCalls.deleteComment).toEqual([
        { commentId: OWN_COMMENT.id },
      ]);
    });
  });

  // a delete outcome and a draft validation error can show
  // together; the composer description must keep both references.
  async function deleteOwnComment() {
    fireEvent.click(
      screen.getByRole("button", { name: /Delete comment by Head Reviewer/ }),
    );
    const dialog = screen.getByRole("alertdialog", {
      name: "Delete review comment?",
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Delete" }));
    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent("Comment deleted.");
    });
  }

  it("keeps delete feedback in the composer description while a validation error shows", async () => {
    renderComments();
    const draft = screen.getByRole("textbox", { name: "Add a review comment" });
    fireEvent.change(draft, { target: { value: " ".repeat(3) } });
    expect(draft).toHaveAccessibleDescription(
      `0 / ${REVIEW_COMMENT_MAX_LENGTH} Comment must contain visible characters.`,
    );

    await deleteOwnComment();

    expect(draft).toHaveAttribute("aria-invalid", "true");
    expect(draft).toHaveAccessibleDescription(
      /Comment must contain visible characters\./,
    );
    expect(draft).toHaveAccessibleDescription(/Comment deleted\./);
  });

  it("describes a valid draft with the delete feedback and no validation error", async () => {
    renderComments();
    const draft = screen.getByRole("textbox", { name: "Add a review comment" });
    fireEvent.change(draft, { target: { value: "Looks fine" } });

    await deleteOwnComment();

    expect(draft).toHaveAttribute("aria-invalid", "false");
    expect(draft).toHaveAccessibleDescription(
      `10 / ${REVIEW_COMMENT_MAX_LENGTH} Comment deleted.`,
    );
  });

  // the hint stays; the validation alert mounts as its own
  // element instead of re-roling the hint paragraph.
  it("keeps the character hint beside a separate validation alert", () => {
    renderComments();
    const draft = screen.getByRole("textbox", { name: "Add a review comment" });
    const hint = screen.getByText(
      `Up to ${REVIEW_COMMENT_MAX_LENGTH} characters.`,
    );

    fireEvent.change(draft, { target: { value: " ".repeat(3) } });

    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("Comment must contain visible characters.");
    expect(alert).not.toBe(hint);
    expect(hint).toBeInTheDocument();
    expect(hint).toHaveTextContent(
      `Up to ${REVIEW_COMMENT_MAX_LENGTH} characters.`,
    );
    expect(hint).not.toHaveAttribute("role");
  });

  it("keeps a failed add visible as inline live feedback", async () => {
    mutationCalls.commentError = new Error("Comment could not be saved");
    renderComments();

    fireEvent.change(
      screen.getByRole("textbox", { name: "Add a review comment" }),
      {
        target: { value: "Ready to publish." },
      },
    );
    fireEvent.click(screen.getByRole("button", { name: "Comment" }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Comment could not be saved",
      );
    });
  });

  function renderOpenDeleteConfirmation() {
    const props = {
      anchor: { itemId: "11111111-1111-4111-8111-111111111111" },
      comments: [OWN_COMMENT, OTHER_COMMENT],
      canReview: true,
      currentUserId: REVIEWER_ID,
      isAdmin: false,
      onMutated: vi.fn(),
    };
    const client = new QueryClient();
    const { rerender } = render(
      <QueryClientProvider client={client}>
        <RecordComments {...props} />
      </QueryClientProvider>,
    );
    fireEvent.click(
      screen.getByRole("button", { name: /Delete comment by Head Reviewer/ }),
    );
    const refresh = (next: {
      readonly canReview: boolean;
      readonly comments: readonly RecordCommentView[];
    }) => {
      rerender(
        <QueryClientProvider client={client}>
          <RecordComments {...props} {...next} />
        </QueryClientProvider>,
      );
    };
    return refresh;
  }

  const confirmation = () =>
    screen.queryByRole("alertdialog", { name: "Delete review comment?" });

  it.each([
    [
      "the reviewer loses review rights",
      { canReview: false, comments: [OWN_COMMENT, OTHER_COMMENT] },
    ],
    [
      "the comment leaves the list",
      { canReview: true, comments: [OTHER_COMMENT] },
    ],
  ])("closes an idle delete confirmation when %s", (_case, next) => {
    const consoleError = vi.spyOn(console, "error");
    const refresh = renderOpenDeleteConfirmation();
    expect(confirmation()).toBeInTheDocument();

    refresh(next);

    expect(confirmation()).not.toBeInTheDocument();
    expect(mutationCalls.deleteComment).toHaveLength(0);
    expect(consoleError).not.toHaveBeenCalled();
  });

  it("keeps the confirmation open while its delete is in flight", async () => {
    let settle = () => undefined as unknown;
    mutationCalls.deletePending = new Promise((resolve) => {
      settle = () => {
        resolve({});
      };
    });
    const refresh = renderOpenDeleteConfirmation();
    const dialog = screen.getByRole("alertdialog", {
      name: "Delete review comment?",
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Delete" }));
    await waitFor(() => {
      expect(mutationCalls.deleteComment).toEqual([
        { commentId: OWN_COMMENT.id },
      ]);
    });

    // A refresh may drop the comment before the mutation settles.
    refresh({ canReview: true, comments: [OTHER_COMMENT] });
    expect(confirmation()).toBeInTheDocument();

    settle();
    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent("Comment deleted.");
    });
  });

  it("does not delete when the confirmation is cancelled", () => {
    renderComments();

    fireEvent.click(
      screen.getByRole("button", { name: /Delete comment by Head Reviewer/ }),
    );
    const dialog = screen.getByRole("alertdialog", {
      name: "Delete review comment?",
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));

    expect(mutationCalls.deleteComment).toHaveLength(0);
    expect(
      screen.queryByRole("alertdialog", { name: "Delete review comment?" }),
    ).not.toBeInTheDocument();
  });

  it("names each delete action with its comment context", () => {
    const secondComment: RecordCommentView = {
      ...OWN_COMMENT,
      id: "44444444-4444-4444-8444-444444444444",
      reviewerName: "Another Reviewer",
      text: "Please add the rollout date.",
    };
    renderWithClient(
      <RecordComments
        anchor={{ itemId: "11111111-1111-4111-8111-111111111111" }}
        comments={[OWN_COMMENT, secondComment]}
        canReview
        currentUserId={REVIEWER_ID}
        isAdmin={false}
        onMutated={vi.fn()}
      />,
    );

    expect(
      screen.getByRole("button", {
        name: "Delete comment by Head Reviewer: Please split this item.",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: "Delete comment by Another Reviewer: Please add the rollout date.",
      }),
    ).toBeInTheDocument();
  });
});

describe("RecordComments — compact touch floor", () => {
  // jsdom cannot evaluate media queries; the class assertions are the teeth.
  it("the per-comment Delete text-link floors its hit area below md", () => {
    renderComments();

    const deleteLink = screen.getByRole("button", {
      name: /Delete comment by Head Reviewer/,
    });
    // Visually it stays a text link; only the hit area grows on phones.
    expect(deleteLink.className).toContain(
      "max-md:min-h-[var(--touch-target-min)]",
    );
    expect(deleteLink.className).toContain(
      "max-md:min-w-[var(--touch-target-min)]",
    );
  });

  it("the composer submit button floors at the touch target below md", () => {
    renderComments();

    const submit = screen.getByRole("button", { name: "Comment" });
    expect(submit.className).toContain(
      "max-md:min-h-[var(--touch-target-min)]",
    );
  });
});

describe("RecordComments — authorization branches", () => {
  it("hides the composer for a non-UUID (synthetic) anchor id", () => {
    renderWithClient(
      <RecordComments
        anchor={{ itemId: "client-temp-id" }}
        comments={[OWN_COMMENT]}
        canReview
        currentUserId={REVIEWER_ID}
        isAdmin={false}
        onMutated={vi.fn()}
      />,
    );

    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });

  it("hides the composer when canReview is false, even for a valid UUID anchor", () => {
    renderWithClient(
      <RecordComments
        anchor={{ itemId: "11111111-1111-4111-8111-111111111111" }}
        comments={[OWN_COMMENT]}
        canReview={false}
        currentUserId={REVIEWER_ID}
        isAdmin={false}
        onMutated={vi.fn()}
      />,
    );

    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });

  it("hides the Delete control for a comment authored by someone else (non-admin)", () => {
    const otherAuthorComment: RecordCommentView = {
      ...OWN_COMMENT,
      id: "44444444-4444-4444-8444-444444444444",
      reviewerId: "55555555-5555-4555-8555-555555555555",
    };
    renderWithClient(
      <RecordComments
        anchor={{ itemId: "11111111-1111-4111-8111-111111111111" }}
        comments={[otherAuthorComment]}
        canReview
        currentUserId={REVIEWER_ID}
        isAdmin={false}
        onMutated={vi.fn()}
      />,
    );

    expect(
      screen.queryByRole("button", { name: /Delete comment by/ }),
    ).not.toBeInTheDocument();
  });

  it("shows the Delete control for every comment when isAdmin, regardless of author", () => {
    const otherAuthorComment: RecordCommentView = {
      ...OWN_COMMENT,
      id: "44444444-4444-4444-8444-444444444444",
      reviewerId: "55555555-5555-4555-8555-555555555555",
    };
    renderWithClient(
      <RecordComments
        anchor={{ itemId: "11111111-1111-4111-8111-111111111111" }}
        comments={[otherAuthorComment]}
        canReview
        currentUserId={REVIEWER_ID}
        isAdmin
        onMutated={vi.fn()}
      />,
    );

    expect(
      screen.getByRole("button", { name: /Delete comment by/ }),
    ).toBeInTheDocument();
  });

  it("shows the Delete control for the caller's own comment when canReview (baseline)", () => {
    renderComments();

    expect(
      screen.getByRole("button", { name: /Delete comment by/ }),
    ).toBeInTheDocument();
  });
});
