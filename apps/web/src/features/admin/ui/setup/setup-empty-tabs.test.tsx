import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { JSX } from "react";
import { describe, expect, it, vi } from "vitest";

import { OpenSetupStepContext } from "../../../../shared/hooks/query/use-open-setup-step";
import { TRPCProxyContext } from "../../../../shared/lib/trpc/trpc-context";
import type { SetupStep } from "../../../../shared/model/setup-steps";
import { expectDefined } from "../../../../test-utils/expect-defined.js";
import { createMockTRPC } from "../../../../test-utils/mock-trpc";
import { GroupsTab } from "../groups/groups-tab";
import { ProductsTab } from "../products-tab/products-tab";
import { UsersTab } from "../use-products-tab-state/users-tab";

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin",
  useRouter: () => ({ replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

const TABS = {
  groups: <GroupsTab groups={[]} users={[]} products={[]} />,
  users: <UsersTab users={[]} groups={[]} />,
  products: <ProductsTab products={[]} users={[]} productFilter={null} />,
} as const satisfies Readonly<Record<string, JSX.Element>>;

function renderEmptyTab(tab: keyof typeof TABS, open: SetupStep | undefined) {
  const { proxy } = createMockTRPC([
    { path: ["admin", "snapshot"] },
    { path: ["admin", "saveUser"], mutation: true },
    { path: ["admin", "deleteUser"], mutation: true },
    { path: ["admin", "deactivateUser"], mutation: true },
    { path: ["admin", "activateUser"], mutation: true },
    { path: ["admin", "saveReportingGroup"], mutation: true },
    { path: ["admin", "archiveReportingGroup"], mutation: true },
    { path: ["admin", "listGroupProducts"], query: [] },
    { path: ["admin", "attachProductToGroup"], mutation: true },
    { path: ["admin", "detachProductFromGroup"], mutation: true },
    { path: ["admin", "listProductGroupOwnership"], query: [] },
    { path: ["admin", "listStageAssignmentCounts"], query: [] },
    { path: ["admin", "saveProject"], mutation: true },
    { path: ["admin", "deleteProject"], mutation: true },
  ]);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <TRPCProxyContext.Provider value={proxy}>
        <OpenSetupStepContext value={open}>{TABS[tab]}</OpenSetupStepContext>
      </TRPCProxyContext.Provider>
    </QueryClientProvider>,
  );
}

// The catalog tabs mount the empty state on their first render, so no wait is needed.
function emptyBlock() {
  return within(expectDefined(document.querySelector<HTMLElement>('[data-slot="empty-state"]')));
}

describe("empty Admin tabs during the first launch", () => {
  it.each([
    ["users", "groups"],
    ["products", "groups"],
    ["products", "users"],
  ] as const)("leads from the empty %s tab to the open %s step", (tab, open) => {
    renderEmptyTab(tab, open);

    const block = emptyBlock();
    expect(block.getByRole("link")).toHaveAttribute("href", `/admin?tab=${open}`);
    expect(block.queryByRole("button")).toBeNull();
  });

  it.each([
    ["groups", "groups"],
    ["users", undefined],
    ["products", undefined],
  ] as const)("opens the add dialog from the empty %s tab", async (tab, open) => {
    renderEmptyTab(tab, open);

    await userEvent.click(emptyBlock().getByRole("button"));

    expect(await screen.findByRole("dialog")).toBeInTheDocument();
  });
});
