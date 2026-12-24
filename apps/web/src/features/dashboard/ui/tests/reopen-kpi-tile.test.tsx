// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";

import { TRPCProxyContext } from "../../../../shared/lib/trpc/trpc-context";
import { createMockTRPC } from "../../../../test-utils/mock-trpc";
import { ReopenKpiTile } from "../week-page/reopen-kpi-tile";

const refuse = () => {
  throw new Error("unavailable");
};
const rows = (nextCursor: string | null) => ({
  items: [{ requestedBy: { name: "Anna Lead" } }],
  nextCursor,
});

function renderTile({ list, count }: { readonly list: unknown; readonly count: unknown }) {
  const { proxy } = createMockTRPC([
    { path: ["admin", "listReopenRequests"], query: list },
    { path: ["admin", "pendingReopenCount"], query: count },
  ]);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  render(
    <QueryClientProvider client={client}>
      <TRPCProxyContext.Provider value={proxy}>
        <ReopenKpiTile />
      </TRPCProxyContext.Provider>
    </QueryClientProvider>,
  );
}

it("counts the loaded requests when the count did not arrive", async () => {
  renderTile({ list: rows(null), count: refuse });

  const link = await screen.findByRole("link", { name: /1 return/ });
  expect(link).toHaveAttribute("href", "#reopen-requests-block");
});

it("says there are more requests than loaded when the count did not arrive", async () => {
  renderTile({ list: rows("next"), count: refuse });

  const link = await screen.findByRole("link", { name: /1\+ return/ });
  expect(link).not.toHaveTextContent("Anna");
});

it("leads nowhere while the requests themselves are missing", async () => {
  renderTile({ list: refuse, count: { count: 2 } });

  expect(await screen.findByText("2")).toBeVisible();
  expect(screen.queryByRole("link")).toBeNull();
});
