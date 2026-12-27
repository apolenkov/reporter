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
  {
    path: ["admin", "jobs", "listPdfRecovery"],
    query: { jobs: [], nextCursor: null, organizationTimeZone: "UTC" },
  },
  { path: ["admin", "jobs", "retryPdfRecovery"], mutation: true as const },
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

const ATTEMPTS_MADE = 3;
const FAILED_AT = Date.parse("2026-05-01T09:00:00Z");
const PAGE_SIZE = 50;
const ID_DIGITS = 3;

export function makeJob(id: string, overrides: Partial<FailedJob> = {}): FailedJob {
  return {
    id,
    name: "send-reminder-email",
    failedReason: "SMTP timeout connecting to mailhog:1025",
    stacktrace: ["at smtpClient.send (smtp.ts:42)"],
    attemptsMade: ATTEMPTS_MADE,
    timestamp: FAILED_AT,
    ...overrides,
  };
}

// Two cursor pages of 50; the factory pages by the injected `cursor`.
export function makePagedMockTRPC(): {
  proxy: TRPCProxy;
  captured: Record<string, CapturedMutation>;
} {
  const firstPage = Array.from({ length: PAGE_SIZE }, (_, i) =>
    makeJob(`job-${String(i).padStart(ID_DIGITS, "0")}`),
  );
  const secondPage = Array.from({ length: 7 }, (_, i) =>
    makeJob(`job-${String(PAGE_SIZE + i).padStart(ID_DIGITS, "0")}`),
  );
  return withInfiniteListFilter(
    createMockTRPC([
      {
        path: ["admin", "jobs", "listFailed"],
        query: (input: { cursor?: number }) => {
          if (input.cursor === 0 || input.cursor === undefined) {
            return Promise.resolve({ jobs: firstPage, nextCursor: PAGE_SIZE });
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
  const wrapper = ({ children }: { readonly children: ReactNode }) => (
    <QueryClientProvider client={qc}>
      <TRPCProxyContext.Provider value={proxy}>{children}</TRPCProxyContext.Provider>
    </QueryClientProvider>
  );
  render(<JobsTab timeZone="Europe/Moscow" />, { wrapper });
}
