import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, type RenderResult } from "@testing-library/react";
import type { ReactNode } from "react";

import { TRPCProxyContext } from "../../../../shared/lib/trpc/trpc-context";
import { createMockTRPC } from "../../../../test-utils/mock-trpc";
import type { ActionPeriod } from "../../model/admin-types/admin-types";
import { ActionLogTab } from "../action-log-tab";
import {
  type ActionLogInput,
  type ActionLogPage,
  ACTORS,
  type UserOption,
} from "./action-log-tab.fixtures";

export function renderTab(
  query: (input: ActionLogInput) => Promise<ActionLogPage>,
  users: UserOption | null = ACTORS,
  periods?: readonly ActionPeriod[],
): RenderResult & { rerenderTab: () => void } {
  const { proxy } = createMockTRPC([{ path: ["admin", "actionLog", "list"], query }]);
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });

  function wrapper({ children }: { readonly children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>
        <TRPCProxyContext.Provider value={proxy}>{children}</TRPCProxyContext.Provider>
      </QueryClientProvider>
    );
  }

  const tab = () => (
    <ActionLogTab users={users ?? undefined} periods={periods} timeZone="Europe/Moscow" />
  );
  const result = render(tab(), { wrapper });
  return {
    ...result,
    rerenderTab: () => {
      result.rerender(tab());
    },
  };
}
