import { act, fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  openAssistant,
  productState,
  renderAssistant,
  submitQuestion,
  successOutcome,
} from "./lead-report-assistant.fixtures";

beforeEach(() => vi.clearAllMocks());
afterEach(() => vi.useRealTimers());

describe("LeadReportAssistant", () => {
  it("preserves clarification state when the request fails before retry", async () => {
    const mutation = renderAssistant();
    mutation.mutationFn
      .mockResolvedValueOnce({
        kind: "clarification_required",
        options: [{ label: "CRM Portal", token: "token-crm" }],
        total: 1,
        truncated: false,
      })
      .mockRejectedValueOnce(new Error("network"))
      .mockResolvedValueOnce(successOutcome);
    await openAssistant();
    submitQuestion("What changed in CRM?");

    fireEvent.click(await screen.findByRole("button", { name: "CRM Portal" }));
    expect(
      await screen.findByText("The assistant could not complete that search."),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await screen.findByText("The release is on track.");

    expect(mutation.calls).toEqual([
      { question: "What changed in CRM?", resolutionTokens: [] },
      { question: "What changed in CRM?", resolutionTokens: ["token-crm"] },
      { question: "What changed in CRM?", resolutionTokens: ["token-crm"] },
    ]);
  });

  it("retries provider unavailability with the submitted question and tokens", async () => {
    const mutation = renderAssistant();
    mutation.mutationFn
      .mockResolvedValueOnce({
        kind: "clarification_required",
        options: [{ label: "CRM Portal", token: "token-crm" }],
        total: 1,
        truncated: false,
      })
      .mockResolvedValueOnce({ kind: "provider_unavailable" })
      .mockResolvedValueOnce(successOutcome);
    await openAssistant();
    submitQuestion("What changed in CRM?");

    fireEvent.click(await screen.findByRole("button", { name: "CRM Portal" }));
    expect(
      await screen.findByText(/AI service is temporarily unavailable/u),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await screen.findByText("The release is on track.");

    expect(mutation.calls).toEqual([
      { question: "What changed in CRM?", resolutionTokens: [] },
      { question: "What changed in CRM?", resolutionTokens: ["token-crm"] },
      { question: "What changed in CRM?", resolutionTokens: ["token-crm"] },
    ]);
  });

  it("shows busy state, prevents duplicate submit, and supports retry after errors", async () => {
    const mutation = renderAssistant();
    let resolveFirst: ((value: unknown) => void) | undefined;
    const pending = new Promise<unknown>((resolve) => {
      resolveFirst = resolve;
    });
    mutation.mutationFn.mockReturnValueOnce(pending);
    await openAssistant();
    submitQuestion();
    expect(screen.getByRole("status")).toHaveTextContent("Reviewing");
    const spinners = document.querySelectorAll(".animate-spin");
    expect(spinners).toHaveLength(2);
    for (const spinner of spinners) {
      expect(spinner).toHaveClass("motion-reduce:animate-none");
    }
    expect(
      screen.getByRole("button", { name: "Searching reports" }),
    ).toBeDisabled();
    await act(async () => {
      resolveFirst?.(successOutcome);
      await pending;
    });
    expect(
      await screen.findByText("The release is on track."),
    ).toBeInTheDocument();

    mutation.mutationFn.mockRejectedValueOnce(new Error("network"));
    submitQuestion("Try again");
    expect(
      await screen.findByText("The assistant could not complete that search."),
    ).toBeInTheDocument();
    mutation.mutationFn.mockResolvedValueOnce(successOutcome);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(
      await screen.findByText("The release is on track."),
    ).toBeInTheDocument();
  });

  it("keeps a newer draft question when an earlier request succeeds", async () => {
    const mutation = renderAssistant();
    let resolveRequest: ((value: unknown) => void) | undefined;
    const pending = new Promise<unknown>((resolve) => {
      resolveRequest = resolve;
    });
    mutation.mutationFn.mockReturnValueOnce(pending);
    await openAssistant();
    submitQuestion("First question");
    fireEvent.change(screen.getByRole("textbox", { name: "Your question" }), {
      target: { value: "New draft question" },
    });

    await act(async () => {
      resolveRequest?.(successOutcome);
      await pending;
    });
    await screen.findByText("The release is on track.");
    expect(screen.getByRole("textbox", { name: "Your question" })).toHaveValue(
      "New draft question",
    );
  });

  it.each([
    ["semantic_index_pending", "The semantic index is still catching up."],
    ["provider_unavailable", "AI service is temporarily unavailable"],
    ["provider_response_incomplete", "stopped before it finished the answer"],
    ["no_results", "No matching report records were found"],
    ["result_set_too_large", "matches too many records"],
    ["invalid_plan", "safe report search"],
    ["ai_not_configured", "not configured yet"],
  ] as const)("renders the %s product state", async (kind, message) => {
    const mutation = renderAssistant();
    mutation.mutationFn.mockResolvedValue(productState(kind));
    await openAssistant();
    submitQuestion();
    expect(
      await screen.findByText(new RegExp(message, "u")),
    ).toBeInTheDocument();
  });

  it.each([
    ["invalid_plan", "Edit question"],
    ["no_results", "Ask another question"],
    ["result_set_too_large", "Narrow question"],
  ] as const)(
    "returns focus to the editor for the %s outcome without retrying",
    async (kind, actionLabel) => {
      const mutation = renderAssistant();
      mutation.mutationFn.mockResolvedValue(productState(kind));
      await openAssistant();
      submitQuestion("Original question");

      const action = await screen.findByRole("button", { name: actionLabel });
      fireEvent.click(action);

      expect(
        screen.getByRole("textbox", { name: "Your question" }),
      ).toHaveFocus();
      expect(mutation.calls).toHaveLength(1);
      expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
    },
  );

  it("returns to editing instead of blind retry when AI is not configured", async () => {
    const mutation = renderAssistant();
    mutation.mutationFn.mockResolvedValue({ kind: "ai_not_configured" });
    await openAssistant();
    submitQuestion();

    expect(
      await screen.findByText(/administrator must configure AI/iu),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Edit question" }));
    expect(
      screen.getByRole("textbox", { name: "Your question" }),
    ).toHaveFocus();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
    expect(mutation.calls).toHaveLength(1);
  });

  it("explains provider throttling instead of blaming the connection", async () => {
    const mutation = renderAssistant();
    mutation.mutationFn.mockResolvedValue({
      kind: "provider_unavailable",
      rateLimit: { retryAfterSeconds: 42 },
    });
    await openAssistant();
    submitQuestion();

    expect(
      await screen.findByText(/rate limit.*42 seconds/iu),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/Check your connection/iu),
    ).not.toBeInTheDocument();
  });

  it("renders resource limits with singular/plural retry wording and retries", async () => {
    const mutation = renderAssistant();
    mutation.mutationFn
      .mockResolvedValueOnce({
        kind: "resource_limited",
        retryAfterSeconds: 1,
      })
      .mockResolvedValueOnce({
        kind: "resource_limited",
        retryAfterSeconds: 2,
      })
      .mockResolvedValueOnce(successOutcome);
    await openAssistant();
    submitQuestion();

    expect(
      await screen.findByText(/busy\. Try again in about 1 second\./u),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(
      await screen.findByText(/busy\. Try again in about 2 seconds\./u),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(
      await screen.findByText("The release is on track."),
    ).toBeInTheDocument();
  });
});
