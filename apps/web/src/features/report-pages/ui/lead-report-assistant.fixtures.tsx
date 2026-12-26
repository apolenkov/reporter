import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { Button } from "@weeklyreport/ui/components/ui/button";
import type { ReactNode } from "react";
import { useState } from "react";

import { SessionContext } from "../../../shared/lib/auth/session-provider";
import { TRPCProxyContext } from "../../../shared/lib/trpc/trpc-context";
import type { CapturedMutation } from "../../../test-utils/mock-trpc";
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

export const productState = (
  kind: string,
):
  | { kind: string; coverage: { risks: number; decisions: number; unknown: boolean } }
  | { kind: string; coverage?: never } =>
  kind === "no_results" ? { kind, coverage: NOTHING_OMITTED } : { kind };

type AssistantAvailability =
  "available" | "not_configured" | "pending" | "error" | "error_then_available";

function availabilityQuery(
  availability: AssistantAvailability,
  nextAttempt: () => number,
): unknown {
  if (availability === "error" || availability === "error_then_available") {
    return () => {
      if (availability === "error_then_available" && nextAttempt() > 0) {
        return { availability: "available" };
      }
      throw new Error("availability failed");
    };
  }
  if (availability === "pending") return "pending";
  return { availability };
}

function AssistantProviders({
  queryClient,
  proxy,
  children,
}: {
  readonly queryClient: QueryClient;
  readonly proxy: ReturnType<typeof createMockTRPC>["proxy"];
  readonly children: ReactNode;
}) {
  return (
    <QueryClientProvider client={queryClient}>
      <SessionContext.Provider
        value={{
          user: { id: "lead-1", name: "Lead", email: "lead@example.com", role: "lead" },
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

export function renderAssistant(
  availability: AssistantAvailability = "available",
  navigable = false,
  asMenuLine = false,
): CapturedMutation {
  let availabilityAttempts = 0;
  const descriptors = [
    { path: ["leadForm", "assistant"], mutation: true },
    {
      path: ["ai", "availability"],
      query: availabilityQuery(availability, () => availabilityAttempts++),
    },
  ];
  const { proxy, captured } = createMockTRPC(descriptors);
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <AssistantProviders queryClient={queryClient} proxy={proxy}>
      {navigable ? <NavigableAssistant /> : <LeadReportAssistant asMenuLine={asMenuLine} />}
    </AssistantProviders>,
  );
  const mutation = captured["leadForm.assistant"];
  if (!mutation) throw new Error("Assistant mutation was not registered");
  return mutation;
}

function NavigableAssistant() {
  const [visible, setVisible] = useState(true);
  return (
    <>
      <Button
        type="button"
        variant="outline"
        onClick={() => {
          setVisible((current) => !current);
        }}
      >
        {visible ? "Navigate away from report" : "Return to report"}
      </Button>
      {visible && <LeadReportAssistant />}
    </>
  );
}

export async function openAssistant(): Promise<HTMLElement> {
  const trigger = await screen.findByRole("button", {
    name: "Open report chat",
  });
  fireEvent.click(trigger);
  return screen.getByRole("dialog", { name: "Report chat" });
}

export function submitQuestion(question = "What changed?"): void {
  fireEvent.change(screen.getByRole("textbox", { name: "Your question" }), {
    target: { value: question },
  });
  fireEvent.click(screen.getByRole("button", { name: "Ask report chat" }));
}
