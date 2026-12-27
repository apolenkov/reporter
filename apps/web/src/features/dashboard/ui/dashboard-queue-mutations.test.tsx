// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";

import { act, fireEvent, render, screen, within } from "@testing-library/react";
import type { ReminderDispatchResult } from "@weeklyreport/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  useMutationMock,
  invalidateQueries,
  invalidateLeadForm,
  invalidateLeadHistory,
  invalidateReview,
  invalidateSubmissionDashboard,
  mutate,
  toastError,
  toastSuccess,
} = vi.hoisted(() => ({
  useMutationMock: vi.fn(),
  invalidateQueries: vi.fn(),
  invalidateLeadForm: vi.fn(),
  invalidateLeadHistory: vi.fn(),
  invalidateReview: vi.fn(),
  invalidateSubmissionDashboard: vi.fn(),
  mutate: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
}));

vi.mock("@tanstack/react-query", () => ({
  useMutation: (options: unknown) => useMutationMock(options) as unknown,
  useQueryClient: () => ({ invalidateQueries }),
}));
vi.mock("sonner", () => ({
  toast: { error: toastError, success: toastSuccess },
}));
vi.mock("../../../shared/lib/query/cache-keys", () => ({
  invalidateLeadForm,
  invalidateLeadHistory,
  invalidateReview,
  invalidateSubmissionDashboard,
}));
vi.mock("../../../shared/lib/trpc/trpc-context", () => ({
  useTRPC: () => ({
    activity: {
      live: { queryOptions: () => ({ queryKey: ["activity.live"] }) },
    },
    leadForm: {
      revoke: {
        mutationOptions: (options: unknown) => ({ kind: "revoke", options }),
      },
    },
    reminders: {
      dispatchPending: {
        mutationOptions: (options: unknown) => ({ kind: "remind", options }),
      },
    },
    review: {
      dashboard: { queryOptions: () => ({ queryKey: ["review.dashboard"] }) },
      verdict: {
        mutationOptions: (options: unknown) => ({ kind: "review", options }),
      },
    },
    weeklyReport: {
      get: { queryOptions: () => ({ queryKey: ["weeklyReport.get"] }) },
    },
  }),
}));
vi.mock("../../../shared/ui/dialogs/confirmation-dialog", () => ({
  ConfirmationDialog: ({
    open,
    failure,
    onConfirm,
  }: {
    readonly open: boolean;
    readonly failure?: string;
    readonly onConfirm: () => void;
  }) =>
    open ? (
      <>
        <button type="button" onClick={onConfirm}>
          Confirm revoke
        </button>
        <p role="alert">{failure}</p>
      </>
    ) : null,
}));

import { RemindLeadButton } from "./dashboard-source-slot/remind-lead-button";
import { RequestChangesButton } from "./reopen-requests-card/request-changes-button";
import { RevokeLeadButton } from "./reopen-requests-card/revoke-lead-button";

const RULE_ID = "40000000-0000-4000-8000-000000000001";

interface MockMutationOptions {
  readonly kind: "remind" | "review" | "revoke";
  readonly options?: MutationCallbacks | undefined;
}

interface MutationCallbacks {
  readonly onSuccess?: (result: unknown) => void;
  readonly onError?: (error: Error) => void;
}

function callbacksFor(
  configuration: MockMutationOptions,
  callOptions?: MutationCallbacks,
): Required<MutationCallbacks> {
  const { options } = configuration;
  if (!options && !callOptions) throw new Error("Mutation callbacks are required");
  // TanStack runs the hook-level callback first, then the call-level one.
  return {
    onSuccess: (result) => {
      options?.onSuccess?.(result);
      callOptions?.onSuccess?.(result);
    },
    onError: (error) => {
      options?.onError?.(error);
      callOptions?.onError?.(error);
    },
  };
}

function mutationResult(kind: MockMutationOptions["kind"]): unknown {
  if (kind === "remind") return { queued: 1, alreadyRequested: 0, failed: 0, skipped: 0 };
  if (kind === "review") return { verdict: "changes_requested", unsubmitted: true };
  return undefined;
}

beforeEach(() => {
  vi.clearAllMocks();
  useMutationMock.mockImplementation((configuration: MockMutationOptions) => ({
    isPending: false,
    mutate: (input: unknown, callOptions?: MutationCallbacks) => {
      mutate(input);
      const result = mutationResult(configuration.kind);
      callbacksFor(configuration, callOptions).onSuccess(result);
    },
    reset: vi.fn(),
  }));
});

describe("dashboard queue mutation transitions", () => {
  it.each([
    { place: "in the row", inDetail: false, icons: 0 },
    { place: "under the arrow", inDetail: true, icons: 1 },
  ])("gives the reminder a full touch target $place", ({ inDetail, icons }) => {
    render(
      <RemindLeadButton
        reportId="10000000-0000-4000-8000-000000000001"
        ruleId={RULE_ID}
        leadId="20000000-0000-4000-8000-000000000001"
        leadName="Alice Lead"
        inDetail={inDetail}
        onMutated={vi.fn()}
      />,
    );

    const button = screen.getByRole("button", { name: "Remind Alice Lead" });
    expect(button).toHaveClass("min-h-(--touch-target-min)");
    expect(button.querySelectorAll("svg")).toHaveLength(icons);
  });

  it("refreshes all queue sources after a per-lead reminder", () => {
    const onMutated = vi.fn();
    render(
      <RemindLeadButton
        reportId="10000000-0000-4000-8000-000000000001"
        ruleId={RULE_ID}
        leadId="20000000-0000-4000-8000-000000000001"
        leadName="Alice Lead"
        onMutated={onMutated}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Remind Alice Lead" }));
    expect(mutate).toHaveBeenCalledWith({
      reportId: "10000000-0000-4000-8000-000000000001",
      ruleId: RULE_ID,
      leadId: "20000000-0000-4000-8000-000000000001",
    });
    expect(onMutated).toHaveBeenCalledTimes(1);
  });

  it("dispatches only once while a per-lead reminder is pending and settled", () => {
    let completion: Required<MutationCallbacks> | undefined;
    useMutationMock.mockImplementation((configuration: MockMutationOptions) => ({
      isPending: false,
      mutate: (input: unknown, callOptions?: MutationCallbacks) => {
        mutate(input);
        completion = callbacksFor(configuration, callOptions);
      },
    }));
    render(
      <RemindLeadButton
        reportId="10000000-0000-4000-8000-000000000001"
        ruleId={RULE_ID}
        leadId="20000000-0000-4000-8000-000000000001"
        leadName="Alice Lead"
        onMutated={vi.fn()}
      />,
    );
    const button = screen.getByRole("button", { name: "Remind Alice Lead" });
    fireEvent.click(button);
    fireEvent.click(button);
    expect(mutate).toHaveBeenCalledTimes(1);
    if (!completion) throw new Error("Missing reminder completion");
    act(() => completion?.onSuccess({ queued: 1, alreadyRequested: 0, failed: 0, skipped: 0 }));
    fireEvent.click(button);
    expect(mutate).toHaveBeenCalledTimes(1);
    expect(button).toBeDisabled();
  });

  it("does not unlock a pending retry when the prior error hold expires", () => {
    vi.useFakeTimers();
    try {
      let attempts = 0;
      useMutationMock.mockImplementation((configuration: MockMutationOptions) => ({
        isPending: false,
        mutate: (input: unknown, callOptions?: MutationCallbacks) => {
          mutate(input);
          attempts += 1;
          if (attempts === 1)
            callbacksFor(configuration, callOptions).onError(new Error("Dispatch failed"));
        },
      }));
      render(
        <RemindLeadButton
          reportId="10000000-0000-4000-8000-000000000001"
          ruleId={RULE_ID}
          leadId="20000000-0000-4000-8000-000000000001"
          leadName="Alice Lead"
          onMutated={vi.fn()}
        />,
      );
      fireEvent.click(screen.getByRole("button", { name: "Remind Alice Lead" }));
      const retry = screen.getByRole("button", { name: "Retry Alice Lead" });
      fireEvent.click(retry);
      act(() => {
        vi.advanceTimersByTime(2500);
      });
      fireEvent.click(retry);
      expect(mutate).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it.each([
    {
      name: "shows no matched sections",
      result: {
        reason: "no-matching-section",
        queued: 0,
        alreadyRequested: 0,
        failed: 0,
        skipped: 0,
      },
      label: "No sections matched",
    },
    {
      name: "shows a queued reminder",
      result: {
        queued: 1,
        alreadyRequested: 0,
        failed: 0,
        skipped: 0,
      },
      label: "Queued",
    },
    {
      name: "shows an already-requested reminder",
      result: {
        queued: 0,
        alreadyRequested: 1,
        failed: 0,
        skipped: 0,
      },
      label: "Already requested",
    },
    {
      name: "shows a terminal state when the rule no longer resolves",
      result: {
        reason: "no-active-rule",
        queued: 0,
        alreadyRequested: 0,
        failed: 0,
        skipped: 0,
      },
      label: "No active rule",
    },
  ] satisfies readonly {
    readonly name: string;
    readonly result: ReminderDispatchResult;
    readonly label: string;
  }[])("$name and disables repeat dispatch", ({ result, label }) => {
    const onMutated = vi.fn();
    useMutationMock.mockImplementation((configuration: MockMutationOptions) => ({
      isPending: false,
      // Positional contract: a later parameter is the one read, so this slot cannot be dropped.
      mutate: (_input: unknown, callOptions?: MutationCallbacks) => {
        callbacksFor(configuration, callOptions).onSuccess(result);
      },
    }));
    render(
      <RemindLeadButton
        reportId="10000000-0000-4000-8000-000000000001"
        ruleId={RULE_ID}
        leadId="20000000-0000-4000-8000-000000000001"
        leadName="Alice Lead"
        onMutated={onMutated}
      />,
    );

    const button = screen.getByRole("button", {
      name: "Remind Alice Lead",
    });
    fireEvent.click(button);

    expect(button).toHaveTextContent(label);
    expect(button).toHaveAccessibleName(`${label} Alice Lead`);
    expect(button).toBeDisabled();
    expect(onMutated).toHaveBeenCalledOnce();
  });

  it("shows a retry state after a reminder error", () => {
    const onMutated = vi.fn();
    useMutationMock.mockImplementation((configuration: MockMutationOptions) => ({
      isPending: false,
      // Positional contract: a later parameter is the one read, so this slot cannot be dropped.
      mutate: (_input: unknown, callOptions?: MutationCallbacks) => {
        callbacksFor(configuration, callOptions).onError(new Error("Dispatch failed"));
      },
    }));
    render(
      <RemindLeadButton
        reportId="10000000-0000-4000-8000-000000000001"
        ruleId={RULE_ID}
        leadId="20000000-0000-4000-8000-000000000001"
        leadName="Alice Lead"
        onMutated={onMutated}
      />,
    );

    const button = screen.getByRole("button", {
      name: "Remind Alice Lead",
    });
    fireEvent.click(button);

    expect(button).toHaveTextContent("Retry");
    expect(button).toHaveAccessibleName("Retry Alice Lead");
    expect(button).toBeEnabled();
    expect(onMutated).not.toHaveBeenCalled();
  });

  it("keeps retry available when a completed mutation reports an enqueue failure", () => {
    const onMutated = vi.fn();
    useMutationMock.mockImplementation((configuration: MockMutationOptions) => ({
      isPending: false,
      // Positional contract: a later parameter is the one read, so this slot cannot be dropped.
      mutate: (_input: unknown, callOptions?: MutationCallbacks) => {
        callbacksFor(configuration, callOptions).onSuccess({
          queued: 0,
          alreadyRequested: 0,
          failed: 1,
          skipped: 0,
        } satisfies ReminderDispatchResult);
      },
    }));
    render(
      <RemindLeadButton
        reportId="10000000-0000-4000-8000-000000000001"
        ruleId={RULE_ID}
        leadId="20000000-0000-4000-8000-000000000001"
        leadName="Alice Lead"
        onMutated={onMutated}
      />,
    );
    const button = screen.getByRole("button", {
      name: "Remind Alice Lead",
    });
    fireEvent.click(button);
    expect(button).toHaveTextContent("Retry");
    expect(button).toBeEnabled();
    expect(screen.getByText("Reminder to Alice Lead failed; retry available")).toBeInTheDocument();
    expect(button.querySelector(".lucide-check")).toBeNull();
    expect(onMutated).toHaveBeenCalledOnce();
  });

  it("asks for a reason, then posts the changes-requested verdict and refreshes the queue", () => {
    const onMutated = vi.fn();
    render(
      <RequestChangesButton
        reportSectionId="30000000-0000-4000-8000-000000000001"
        version={4}
        leadName="Alice Lead"
        onMutated={onMutated}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Request changes from Alice Lead" }));
    expect(mutate).not.toHaveBeenCalled();
    const dialog = within(screen.getByRole("dialog"));
    fireEvent.click(dialog.getByRole("button", { name: "Request changes" }));
    expect(mutate).not.toHaveBeenCalled();
    expect(dialog.getByRole("alert")).toHaveTextContent("Enter a reason");

    fireEvent.change(dialog.getByLabelText("Reason for the reporter"), {
      target: { value: "Add the missing risk owner." },
    });
    fireEvent.click(dialog.getByRole("button", { name: "Request changes" }));
    expect(mutate).toHaveBeenCalledWith({
      reportSectionId: "30000000-0000-4000-8000-000000000001",
      verdict: "changes_requested",
      version: 4,
      comment: "Add the missing risk owner.",
    });
    expect(invalidateReview).toHaveBeenCalledTimes(1);
    expect(onMutated).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("refreshes lead, dashboard and history projections after per-lead revoke", () => {
    const onMutated = vi.fn();
    render(
      <RevokeLeadButton
        reportSectionId="30000000-0000-4000-8000-000000000001"
        leadName="Alice Lead"
        onMutated={onMutated}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /revoke alice/i }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm revoke" }));
    expect(mutate).toHaveBeenCalledWith({
      reportSectionId: "30000000-0000-4000-8000-000000000001",
    });
    expect(invalidateLeadForm).toHaveBeenCalledTimes(1);
    expect(invalidateLeadHistory).toHaveBeenCalledTimes(1);
    expect(invalidateSubmissionDashboard).toHaveBeenCalledTimes(1);
    expect(onMutated).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("button", { name: "Confirm revoke" })).not.toBeInTheDocument();
  });

  it.each([
    [
      "the action copy without transport detail",
      "Failed to fetch",
      "Failed to revoke Alice Lead's submission",
    ],
    [
      "a curated server message",
      "Only submitted sections can be revoked.",
      "Вернуть в черновик можно только отправленный раздел.",
    ],
    // Table-driven case: the callback arguments follow the case-tuple positions.
  ])("keeps a failed revoke in its dialog with %s", (_case, message, shown) => {
    useMutationMock.mockReturnValue({
      isPending: false,
      error: new Error(message),
      mutate,
      reset: vi.fn(),
    });
    render(
      <RevokeLeadButton
        reportSectionId="30000000-0000-4000-8000-000000000001"
        leadName="Alice Lead"
        onMutated={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /revoke alice/i }));

    expect(screen.getByRole("alert")).toHaveTextContent(shown);
    expect(toastError).not.toHaveBeenCalled();
  });
});
