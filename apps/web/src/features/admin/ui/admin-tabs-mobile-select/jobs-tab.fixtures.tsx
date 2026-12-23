import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import type { FailedJob } from "@weeklyreport/shared";
import type { ReactNode } from "react";

import type { TRPCProxy } from "../../../../shared/lib/trpc/trpc";
import { TRPCProxyContext } from "../../../../shared/lib/trpc/trpc-context";
import type { CapturedMutation } from "../../../../test-utils/mock-trpc";
import { createMockTRPC } from "../../../../test-utils/mock-trpc";
import { JobsTab } from "../jobs-tab/jobs-tab";

export const BASE_DESCRIPTORS = [
  { path: ["admin", "jobs", "retryFailed"], mutation: true as const },
  { path: ["admin", "jobs", "removeFailed"], mutation: true as const },
  { path: ["admin", "dlqCount"], query: { count: 0, byQueue: [] } },
];

export function withInfiniteListFilter(mock: ReturnType<typeof createMockTRPC>): {
  proxy: TRPCProxy;
  captured: Record<string, CapturedMutation>;
} {
  const listFailed = mock.proxy.admin.jobs.listFailed;
  Object.assign(listFailed, {
    infiniteQueryFilter: () => listFailed.pathFilter(),
  });
  return mock;
}

function makePendingMockTRPC() {
  return withInfiniteListFilter(
    createMockTRPC([
      // "pending" — never resolves so listQuery.isPending stays true.
      { path: ["admin", "jobs", "listFailed"], query: "pending" },
      ...BASE_DESCRIPTORS,
    ]),
  );
}

export function makeJob(id: string, overrides: Partial<FailedJob> = {}): FailedJob {
  return {
    id,
    name: "send-reminder-email",
    failedReason: "SMTP timeout connecting to mailhog:1025",
    stacktrace: ["at smtpClient.send (smtp.ts:42)"],
    attemptsMade: 3,
    timestamp: Date.UTC(2026, 4, 1, 9, 0, 0),
    ...overrides,
  };
}

// Two cursor pages of 50; the factory pages by the injected `cursor`.
export function makePagedMockTRPC(): {
  proxy: TRPCProxy;
  captured: Record<string, CapturedMutation>;
} {
  const firstPage = Array.from({ length: 50 }, (_, i) =>
    makeJob(`job-${String(i).padStart(3, "0")}`),
  );
  const secondPage = Array.from({ length: 7 }, (_, i) =>
    makeJob(`job-${String(50 + i).padStart(3, "0")}`),
  );
  return withInfiniteListFilter(
    createMockTRPC([
      {
        path: ["admin", "jobs", "listFailed"],
        query: (input: { cursor?: number }) => {
          if (input.cursor === 0 || input.cursor === undefined) {
            return Promise.resolve({ jobs: firstPage, nextCursor: 50 });
          }
          return Promise.resolve({ jobs: secondPage, nextCursor: null });
        },
      },
      ...BASE_DESCRIPTORS,
    ]),
  );
}

export function renderPendingTab(): void {
  const { proxy } = makePendingMockTRPC();
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  function Wrapper({ children }: { readonly children: ReactNode }) {
    return (
      <QueryClientProvider client={qc}>
        <TRPCProxyContext.Provider value={proxy}>{children}</TRPCProxyContext.Provider>
      </QueryClientProvider>
    );
  }
  render(<JobsTab timeZone="Europe/Moscow" />, { wrapper: Wrapper });
}
