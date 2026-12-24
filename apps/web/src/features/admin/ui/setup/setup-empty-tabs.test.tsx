import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { JSX } from "react";
import { describe, expect, it, vi } from "vitest";

import { OpenSetupStepContext } from "../../../../shared/hooks/query/use-open-setup-step";
import { TRPCProxyContext } from "../../../../shared/lib/trpc/trpc-context";
import type { SetupStep } from "../../../../shared/model/setup-steps";
import { expectDefined } from "../../../../test-utils/expect-defined.js";
import { createMockTRPC } from "../../../../test-utils/mock-trpc";
import { ActivitiesTab } from "../activities-tab";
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
  activities: <ActivitiesTab groups={[]} users={[]} products={[]} />,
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
    { path: ["projectActivity", "list"], query: [] },
    { path: ["projectActivity", "create"], mutation: true },
    { path: ["projectActivity", "update"], mutation: true },
    { path: ["projectActivity", "archive"], mutation: true },
    { path: ["projectActivity", "attachLead"], mutation: true },
    { path: ["projectActivity", "detachLead"], mutation: true },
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

// The activity list loads with its own query, so the block appears a tick later.
async function emptyBlock() {
  const block = await waitFor(() =>
    expectDefined(document.querySelector<HTMLElement>('[data-slot="empty-state"]')),
  );
  return within(block);
}

describe("empty Admin tabs during the first launch", () => {
  it.each([
    ["users", "groups"],
    ["products", "groups"],
    ["products", "users"],
    ["activities", "groups"],
  ] as const)("leads from the empty %s tab to the open %s step", async (tab, open) => {
    renderEmptyTab(tab, open);

    const block = await emptyBlock();
    expect(block.getByRole("link")).toHaveAttribute("href", `/admin?tab=${open}`);
    expect(block.queryByRole("button")).toBeNull();
  });

  it.each([
    ["groups", "groups"],
    ["users", undefined],
    ["products", undefined],
    ["activities", undefined],
  ] as const)("opens the add dialog from the empty %s tab", async (tab, open) => {
    renderEmptyTab(tab, open);

    await userEvent.click((await emptyBlock()).getByRole("button"));

    expect(await screen.findByRole("dialog")).toBeInTheDocument();
  });
});
