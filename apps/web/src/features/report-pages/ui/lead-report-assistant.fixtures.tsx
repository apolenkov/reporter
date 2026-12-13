import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { useState } from "react";

import { SessionContext } from "../../../shared/lib/auth/session-provider";
import { TRPCProxyContext } from "../../../shared/lib/trpc/trpc-context";
import { createMockTRPC } from "../../../test-utils/mock-trpc";
import { LeadReportAssistant } from "./lead-report-assistant";
import { LeadReportAssistantStore } from "./lead-report-assistant-store";

export const REPORT_ID = "11111111-1111-4111-8111-111111111111";

export const successOutcome = {
  kind: "ok" as const,
  answerMarkdown: "**The release is on track.** [S1]",
  citations: [
    {
      sourceId: "S1",
      reportId: REPORT_ID,
      periodLabel: "Week 31",
      authorName: "Lead",
      subjectName: "Portal",
      recordKind: "item",
    },
  ],
  coverage: { risks: 0, decisions: 0, unknown: false },
  metadata: { truncated: false, insufficientEvidence: false },
};

// An empty answer always says what the readable corpus leaves out.
const NOTHING_OMITTED = { risks: 0, decisions: 0, unknown: false };

export const productState = (kind: string) =>
  kind === "no_results" ? { kind, coverage: NOTHING_OMITTED } : { kind };

export function renderAssistant(
  availability:
    | "available"
    | "not_configured"
    | "pending"
    | "error"
    | "error_then_available" = "available",
  navigable = false,
) {
  let availabilityAttempts = 0;
  const descriptors = [
    { path: ["leadForm", "assistant"], mutation: true },
    {
      path: ["ai", "availability"],
      query:
        availability === "error" || availability === "error_then_available"
          ? () => {
              if (
                availability === "error_then_available" &&
                availabilityAttempts++ > 0
              ) {
                return { availability: "available" };
              }
              throw new Error("availability failed");
            }
          : availability === "pending"
            ? "pending"
            : { availability },
    },
  ];
  const { proxy, captured } = createMockTRPC(descriptors);
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  function Wrapper({ children }: { readonly children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>
        <SessionContext.Provider
          value={{
            user: {
              id: "lead-1",
              name: "Lead",
              email: "lead@example.com",
              role: "lead",
            },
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
  render(
    <Wrapper>
      {navigable ? <NavigableAssistant /> : <LeadReportAssistant />}
    </Wrapper>,
  );
  const mutation = captured["leadForm.assistant"];
  if (!mutation) throw new Error("Assistant mutation was not registered");
  return mutation;
}

function NavigableAssistant() {
  const [visible, setVisible] = useState(true);
  return (
    <>
      <button type="button" onClick={() => setVisible((current) => !current)}>
        {visible ? "Navigate away from report" : "Return to report"}
      </button>
      {visible && <LeadReportAssistant />}
    </>
  );
}

export async function openAssistant() {
  const trigger = await screen.findByRole("button", {
    name: "Open report chat",
  });
  fireEvent.click(trigger);
  return screen.getByRole("dialog", { name: "Report chat" });
}

export function submitQuestion(question = "What changed?") {
  fireEvent.change(screen.getByRole("textbox", { name: "Your question" }), {
    target: { value: question },
  });
  fireEvent.click(screen.getByRole("button", { name: "Ask report chat" }));
}
