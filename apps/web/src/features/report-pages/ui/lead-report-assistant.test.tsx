import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { reportAssistantOutcomeSchema } from "@weeklyreport/shared";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SessionContext, type SessionUser } from "../../../shared/lib/auth/session-provider";
import { TRPCProxyContext } from "../../../shared/lib/trpc/trpc-context";
import { createMockTRPC } from "../../../test-utils/mock-trpc";
import { LeadReportAssistant } from "./lead-report-assistant";
import {
  openAssistant,
  renderAssistant,
  REPORT_ID,
  submitQuestion,
  successOutcome,
} from "./lead-report-assistant.fixtures";
import { LeadReportAssistantMarkdown } from "./lead-report-assistant-content/lead-report-assistant-markdown";
import { LeadReportAssistantStore } from "./lead-report-assistant-store";

beforeEach(() => vi.clearAllMocks());
afterEach(() => vi.useRealTimers());

describe("LeadReportAssistant", () => {
  it("keeps Chat visible but disabled when AI is not configured", async () => {
    renderAssistant("not_configured");

    const trigger = await screen.findByRole("button", {
      name: "Report chat unavailable",
    });
    const reason = "Report chat is unavailable until an administrator configures AI";
    expect(trigger).toHaveAttribute("aria-disabled", "true");
    expect(trigger).toBeEnabled();
    expect(trigger).toHaveAccessibleDescription(reason);
    act(() => {
      trigger.focus();
    });
    expect((await screen.findAllByText(reason)).length).toBeGreaterThan(0);
    expect(await screen.findByRole("tooltip")).toHaveTextContent(reason);
    expect(trigger).toHaveFocus();
    expect(trigger).toHaveAccessibleDescription(reason);
    fireEvent.click(trigger);
    expect(screen.getByRole("tooltip")).toHaveTextContent(reason);
    expect(trigger).toHaveFocus();
    expect(trigger).toHaveAccessibleDescription(reason);
    expect(screen.queryByText("Lead workspace")).not.toBeInTheDocument();

    act(() => {
      trigger.blur();
    });
    await waitFor(() => {
      expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
    });
    expect(trigger).toHaveAccessibleDescription(reason);
  });

  it("keeps the reason open when the pointer reaches the focused button", async () => {
    renderAssistant("not_configured");
    const trigger = await screen.findByRole("button", { name: "Report chat unavailable" });
    act(() => {
      trigger.focus();
    });
    const reason = "Report chat is unavailable until an administrator configures AI";
    expect(await screen.findByRole("tooltip")).toHaveTextContent(reason);

    await userEvent.hover(trigger);
    // Radix opens and closes hints on timers, so give a wrong close time to show.
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));

    expect(screen.getByRole("tooltip")).toHaveTextContent(reason);
  });

  it("explains the unavailable Chat on a tap that brings no focus", async () => {
    renderAssistant("not_configured");

    fireEvent.click(await screen.findByRole("button", { name: "Report chat unavailable" }));

    expect(await screen.findByRole("tooltip")).toHaveTextContent(
      "Report chat is unavailable until an administrator configures AI",
    );
  });

  it("keeps the availability message visible in the menu while checking", async () => {
    renderAssistant("pending", false, true);
    const label = "Checking report chat availability";
    const trigger = await screen.findByRole("button", { name: label, busy: true });
    expect(trigger.querySelector("[data-button-content]")).toHaveTextContent(label);
    expect(trigger.querySelector(".opacity-0")).toBeNull();
    expect(
      [...trigger.querySelectorAll<HTMLElement>("[data-reserve-label]")].map(
        (node) => node.dataset.reserveLabel,
      ),
    ).toEqual(expect.arrayContaining([label, "Open report chat", "Report chat unavailable"]));
  });

  it("keeps Chat disabled while availability is pending", async () => {
    renderAssistant("pending");

    const trigger = await screen.findByRole("button", {
      name: "Checking report chat availability",
    });
    expect(trigger).toHaveAttribute("aria-disabled", "true");
    expect(trigger).toHaveAttribute("aria-busy", "true");
    expect(trigger.querySelector("svg")).toHaveClass("animate-spin", "motion-reduce:animate-none");
  });

  it("keeps Chat disabled when availability fails", async () => {
    renderAssistant("error");

    expect(await screen.findByRole("button", { name: "Report chat unavailable" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    expect(
      screen.getByRole("button", {
        name: "Retry report chat availability check",
      }),
    ).toBeEnabled();
  });

  it("offers an accessible retry when availability cannot be checked", async () => {
    renderAssistant("error_then_available");
    const retry = await screen.findByRole("button", {
      name: "Retry report chat availability check",
    });
    expect(retry).toBeEnabled();
    fireEvent.click(retry);
    expect(await screen.findByRole("button", { name: "Open report chat" })).toBeEnabled();
  });

  it("keeps the same focused Chat trigger when availability recovers", async () => {
    renderAssistant("error_then_available");
    const trigger = await screen.findByRole("button", { name: "Report chat unavailable" });
    act(() => {
      trigger.focus();
    });
    expect(trigger).toHaveFocus();
    fireEvent.click(screen.getByRole("button", { name: "Retry report chat availability check" }));

    const availableTrigger = await screen.findByRole("button", { name: "Open report chat" });
    expect(availableTrigger).toBe(trigger);
    expect(availableTrigger).toHaveFocus();
    expect(availableTrigger).toBeEnabled();
  });

  it("opens a focus-safe Sheet and retains transient state on close", async () => {
    renderAssistant();
    await openAssistant();
    const question = screen.getByRole("textbox", { name: "Your question" });
    expect(question).toHaveAttribute("data-slot", "textarea");
    expect(question).toHaveClass("border-input");
    expect(
      screen.getByText(
        /This exchange stays in memory.*Reloading, signing out, or switching accounts clears it\./u,
      ),
    ).toBeInTheDocument();
    fireEvent.change(question, { target: { value: "A temporary question" } });
    // R66: the dismiss control is a full-size touch target, not a bare glyph.
    expect(screen.getByRole("button", { name: "Close" })).toHaveClass("size-11");
    fireEvent.click(screen.getByRole("button", { name: "Close" }));

    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "Report chat" })).toBeNull();
    });
    await openAssistant();
    expect(screen.getByRole("textbox", { name: "Your question" })).toHaveValue(
      "A temporary question",
    );
  });

  it("renders grounded Markdown safely and links only authorized sources", async () => {
    const mutation = renderAssistant();
    mutation.mutationFn.mockResolvedValue(successOutcome);
    await openAssistant();
    submitQuestion();

    expect(await screen.findByText("The release is on track.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /S1.*Week 31.*Portal/u })).toHaveAttribute(
      "href",
      `/reporter/report/${REPORT_ID}`,
    );

    const { container } = render(
      <LeadReportAssistantMarkdown markdown="<script>alert(1)</script>" />,
    );
    expect(container.querySelector("script")).toBeNull();
    expect(container).toHaveTextContent("<script>alert(1)</script>");
  });

  it("renders repeated Markdown lines and inline segments without duplicate keys", () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(vi.fn());

    render(<LeadReportAssistantMarkdown markdown={"Repeated\nRepeated\n\n\nSame **bold** Same"} />);

    expect(
      consoleError.mock.calls.some((call) =>
        call.some((value) => String(value).includes("same key")),
      ),
    ).toBe(false);
    consoleError.mockRestore();
  });

  it.each([4, 5, 6] as const)(
    "keeps H%d answer headings below the page title and semantic bullets through Chat",
    async (level) => {
      const mutation = renderAssistant();
      const heading = `Depth ${level}`;
      const answerMarkdown = [
        "# Overview",
        "## Details",
        "### Note",
        `${"#".repeat(level)} ${heading}`,
        "- First",
        "* Second",
      ].join("\n");
      mutation.mutationFn.mockResolvedValueOnce(
        reportAssistantOutcomeSchema.parse({
          ...successOutcome,
          answerMarkdown,
        }),
      );
      const dialog = await openAssistant();
      submitQuestion();

      expect(
        await within(dialog).findByRole("heading", {
          level: 3,
          name: "Overview",
        }),
      ).toBeInTheDocument();
      expect(
        within(dialog).getByRole("heading", { level: 4, name: "Details" }),
      ).toBeInTheDocument();
      expect(within(dialog).getByRole("heading", { level: 5, name: "Note" })).toBeInTheDocument();
      expect(within(within(dialog).getByRole("list")).getAllByRole("listitem")).toHaveLength(2);
      expect(within(dialog).getByRole("heading", { level: 6, name: heading })).toBeInTheDocument();
    },
  );

  it.each([
    { markdown: "a **b", visible: "a **b", bold: [] },
    { markdown: "a **b** c", visible: "a b c", bold: ["b"] },
    {
      markdown: "**one** and **two** then **tail",
      visible: "one and two then **tail",
      bold: ["one", "two"],
    },
    { markdown: "**", visible: "**", bold: [] },
  ])("keeps unmatched emphasis literal in Chat: $markdown", async ({ markdown, visible, bold }) => {
    const mutation = renderAssistant();
    mutation.mutationFn.mockResolvedValueOnce(
      reportAssistantOutcomeSchema.parse({
        ...successOutcome,
        answerMarkdown: markdown,
      }),
    );
    const dialog = await openAssistant();
    submitQuestion();

    await within(dialog).findByRole("link", { name: /S1.*Week 31.*Portal/u });
    expect(Array.from(dialog.querySelectorAll("p"), (element) => element.textContent)).toContain(
      visible,
    );
    expect(Array.from(dialog.querySelectorAll("strong"), (element) => element.textContent)).toEqual(
      bold,
    );
  });

  it("uses the shared mobile touch target for assistant submit", async () => {
    renderAssistant();
    await openAssistant();

    expect(screen.getByRole("button", { name: "Ask report chat" })).toHaveAttribute(
      "data-size",
      "touch",
    );
  });

  it("states how many clarification matches are shown when the list is truncated", async () => {
    const mutation = renderAssistant();
    mutation.mutationFn.mockResolvedValueOnce({
      kind: "clarification_required",
      options: [{ label: "CRM Portal", token: "token-crm" }],
      total: 21,
      truncated: true,
    });
    await openAssistant();
    submitQuestion("What changed in CRM?");

    expect(
      await screen.findByText("Showing 1 of 21 matches. Refine your question to narrow them down."),
    ).toBeInTheDocument();
  });

  it("shows no truncation message when every clarification match is listed", async () => {
    const mutation = renderAssistant();
    mutation.mutationFn.mockResolvedValueOnce({
      kind: "clarification_required",
      options: [{ label: "CRM Portal", token: "token-crm" }],
      total: 1,
      truncated: false,
    });
    await openAssistant();
    submitQuestion("What changed in CRM?");

    expect(await screen.findByRole("button", { name: "CRM Portal" })).toBeInTheDocument();
    expect(screen.queryByText(/Showing .* matches/)).not.toBeInTheDocument();
  });

  it("resubmits the original question plus the selected clarification token", async () => {
    const mutation = renderAssistant();
    mutation.mutationFn
      .mockResolvedValueOnce({
        kind: "clarification_required",
        options: [{ label: "CRM Portal", token: "token-crm" }],
        total: 1,
        truncated: false,
      })
      .mockResolvedValueOnce(successOutcome)
      .mockResolvedValueOnce(successOutcome);
    await openAssistant();
    submitQuestion("What changed in CRM?");

    fireEvent.click(await screen.findByRole("button", { name: "CRM Portal" }));
    await screen.findByText("The release is on track.");
    expect(mutation.calls).toEqual([
      { question: "What changed in CRM?", resolutionTokens: [] },
      { question: "What changed in CRM?", resolutionTokens: ["token-crm"] },
    ]);

    submitQuestion("What is blocked in ERP?");
    await waitFor(() => {
      expect(mutation.calls).toHaveLength(3);
    });
    expect(mutation.calls[2]).toEqual({
      question: "What is blocked in ERP?",
      resolutionTokens: [],
    });
  });

  it("clears the exchange when the authenticated user changes", async () => {
    let currentUser: SessionUser = {
      id: "lead-1",
      name: "Lead",
      email: "lead@example.com",
      role: "lead",
    };
    const descriptors = [
      { path: ["leadForm", "assistant"], mutation: true },
      { path: ["ai", "availability"], query: { availability: "available" } },
    ];
    const { proxy, captured } = createMockTRPC(descriptors);
    const mutation = captured["leadForm.assistant"];
    if (!mutation) throw new Error("Assistant mutation was not registered");
    mutation.mutationFn.mockResolvedValue(successOutcome);
    const queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    });
    function Wrapper({ children }: { readonly children: ReactNode }) {
      return (
        <QueryClientProvider client={queryClient}>
          <SessionContext.Provider
            value={{
              user: currentUser,
              organization: null,
              isLoading: false,
              isAuthenticated: true,
            }}
          >
            <TRPCProxyContext.Provider value={proxy}>
              <LeadReportAssistantStore>{children}</LeadReportAssistantStore>
            </TRPCProxyContext.Provider>
          </SessionContext.Provider>
        </QueryClientProvider>
      );
    }
    const { rerender } = render(
      <Wrapper>
        <LeadReportAssistant />
      </Wrapper>,
    );

    await openAssistant();
    submitQuestion("Lead one's private question");
    await screen.findByText("The release is on track.");

    currentUser = { ...currentUser, id: "lead-2" };
    rerender(
      <Wrapper>
        <LeadReportAssistant />
      </Wrapper>,
    );

    await waitFor(() => {
      expect(screen.queryByText("The release is on track.")).not.toBeInTheDocument();
    });
    expect(screen.queryByText("Lead one's private question")).toBeNull();
    expect(screen.getByRole("textbox", { name: "Your question" })).toHaveValue("");
  });

  it("keeps the new user's exchange empty when a pending answer resolves after switching accounts", async () => {
    let currentUser: SessionUser = {
      id: "lead-1",
      name: "Lead",
      email: "lead@example.com",
      role: "lead",
    };
    const descriptors = [
      { path: ["leadForm", "assistant"], mutation: true },
      { path: ["ai", "availability"], query: { availability: "available" } },
    ];
    const { proxy, captured } = createMockTRPC(descriptors);
    const mutation = captured["leadForm.assistant"];
    if (!mutation) throw new Error("Assistant mutation was not registered");
    let resolveRequest: ((value: unknown) => void) | undefined;
    const pending = new Promise<unknown>((resolve) => {
      resolveRequest = resolve;
    });
    mutation.mutationFn.mockReturnValueOnce(pending);
    const queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    });
    function Wrapper({ children }: { readonly children: ReactNode }) {
      return (
        <QueryClientProvider client={queryClient}>
          <SessionContext.Provider
            value={{
              user: currentUser,
              organization: null,
              isLoading: false,
              isAuthenticated: true,
            }}
          >
            <TRPCProxyContext.Provider value={proxy}>
              <LeadReportAssistantStore>{children}</LeadReportAssistantStore>
            </TRPCProxyContext.Provider>
          </SessionContext.Provider>
        </QueryClientProvider>
      );
    }
    const { rerender } = render(
      <Wrapper>
        <LeadReportAssistant />
      </Wrapper>,
    );

    await openAssistant();
    submitQuestion("Lead one's pending question");
    expect(screen.getByRole("status")).toHaveTextContent("Reviewing");

    currentUser = { ...currentUser, id: "lead-2" };
    rerender(
      <Wrapper>
        <LeadReportAssistant />
      </Wrapper>,
    );

    await waitFor(() => {
      expect(screen.queryByRole("status")).toBeNull();
    });
    expect(screen.getByRole("textbox", { name: "Your question" })).toHaveValue("");
    expect(screen.getByRole("button", { name: "Ask report chat" })).toBeInTheDocument();

    await act(async () => {
      resolveRequest?.(successOutcome);
      await pending;
    });

    expect(screen.queryByText("The release is on track.")).toBeNull();
    expect(screen.queryByText("Lead one's pending question")).toBeNull();
    expect(screen.queryByRole("link", { name: /S1.*Week 31.*Portal/u })).toBeNull();
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.getByRole("textbox", { name: "Your question" })).toHaveValue("");
  });

  it("completes a pending exchange while the assistant surface is unmounted", async () => {
    const mutation = renderAssistant("available", true);
    let resolveRequest: ((value: unknown) => void) | undefined;
    const pending = new Promise<unknown>((resolve) => {
      resolveRequest = resolve;
    });
    mutation.mutationFn.mockReturnValueOnce(pending);
    await openAssistant();
    submitQuestion("What changed while I navigate?");

    fireEvent.click(screen.getByText("Navigate away from report"));
    expect(screen.queryByRole("button", { name: "Open report chat" })).toBeNull();

    await act(async () => {
      resolveRequest?.(successOutcome);
      await pending;
    });
    fireEvent.click(screen.getByRole("button", { name: "Return to report" }));
    await openAssistant();

    expect(await screen.findByText("The release is on track.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Ask report chat" })).toBeEnabled();
  });
});
