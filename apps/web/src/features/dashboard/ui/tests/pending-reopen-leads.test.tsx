// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { expect, it } from "vitest";

import { TRPCProxyContext } from "../../../../shared/lib/trpc/trpc-context";
import { createMockTRPC } from "../../../../test-utils/mock-trpc";
import { usePendingReopenLeadIds } from "../dashboard-parts/dashboard-panel-helpers";

const request = (leadId: string, reportId: string) => ({
  requestedBy: { id: leadId },
  report: { id: reportId },
});

it("marks only requests for the open week, from every page", async () => {
  const { proxy } = createMockTRPC([
    {
      path: ["admin", "listReopenRequests"],
      query: (input: { readonly cursor?: string }) =>
        input.cursor === undefined
          ? { items: [request("earlier-week", "report-1")], nextCursor: "page-2" }
          : { items: [request("open-week", "report-2")], nextCursor: null },
    },
  ]);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  const wrapper = ({ children }: { readonly children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <TRPCProxyContext.Provider value={proxy}>{children}</TRPCProxyContext.Provider>
    </QueryClientProvider>
  );

  const { result } = renderHook(() => usePendingReopenLeadIds("report-2"), { wrapper });

  await waitFor(() => {
    expect([...result.current]).toEqual(["open-week"]);
  });
});
