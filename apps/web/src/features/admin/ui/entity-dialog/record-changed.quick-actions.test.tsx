import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ADMIN_RECORD_CHANGED_MESSAGE } from "@weeklyreport/shared";
import type { ReactElement } from "react";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { TRPCProxyContext } from "../../../../shared/lib/trpc/trpc-context";
import { expectDefined } from "../../../../test-utils/expect-defined.js";
import { createMockTRPC } from "../../../../test-utils/mock-trpc";
import type {
  AdminGroupView,
  AdminProductView,
  AdminUserView,
} from "../../model/admin-types/admin-types";
import { ActivitiesTab } from "../activities-tab";
import { GroupsTab } from "../groups/groups-tab";
import { ProductsTab } from "../products-tab/products-tab";
import { UsersTab } from "../use-products-tab-state/users-tab";

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({
    back: () => undefined,
    forward: () => undefined,
    refresh: () => undefined,
    replace: () => undefined,
    push: () => undefined,
    prefetch: () => undefined,
  }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const VERSION = "2026-07-15T10:00:00.000Z";
const LIST_REFRESHED =
  "Another administrator changed this record. The list is up to date now: check the record and try again.";

const GROUP: AdminGroupView = {
  id: "g1",
  name: "Alpha",
  description: null,
  archived: true,
  headUserId: null,
  updatedAt: VERSION,
};

const USER: AdminUserView = {
  id: "u1",
  name: "Stone Alice",
  lastName: "Stone",
  firstName: "Alice",
  middleName: null,
  position: null,
  email: "alice@example.com",
  role: "lead",
  groupId: "g1",
  department: "Alpha",
  isActive: true,
  updatedAt: VERSION,
};

const PRODUCT: AdminProductView = {
  id: "p1",
  name: "Checkout",
  leadOwnerId: "u1",
  stages: [],
  status: "active",
  updatedAt: VERSION,
};

const ACTIVITY = {
  id: "a1",
  name: "Old Activity",
  groupId: "g1",
  linkedProducts: [],
  jiraAccounts: [],
  archived: false,
  leadIds: [],
  updatedAt: new Date(VERSION),
};

const MUTATIONS = [
  "admin.saveUser",
  "admin.deleteUser",
  "admin.deactivateUser",
  "admin.activateUser",
  "admin.saveReportingGroup",
  "admin.archiveReportingGroup",
  "admin.attachProductToGroup",
  "admin.detachProductFromGroup",
  "admin.saveProject",
  "admin.deleteProject",
  "projectActivity.create",
  "projectActivity.update",
  "projectActivity.archive",
  "projectActivity.attachLead",
  "projectActivity.detachLead",
];
const CACHES = [
  "admin.snapshot",
  "admin.getSettings",
  "admin.getOrganization",
  "org.getPublic",
  "auth.me",
  "weeklyReport.get",
];

function renderTab(tab: ReactElement, listActivities: () => unknown = () => [ACTIVITY]) {
  const { proxy, captured } = createMockTRPC([
    ...MUTATIONS.map((name) => ({ path: name.split("."), mutation: true })),
    ...CACHES.map((name) => ({ path: name.split(".") })),
    { path: ["admin", "listGroupProducts"], query: [] },
    { path: ["admin", "listProductGroupOwnership"], query: [] },
    { path: ["admin", "listStageAssignmentCounts"], query: [] },
    { path: ["admin", "listProductGroups"], query: [] },
    { path: ["projectActivity", "list"], query: listActivities },
  ]);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const refreshed = vi.spyOn(client, "invalidateQueries");
  render(
    <QueryClientProvider client={client}>
      <TRPCProxyContext.Provider value={proxy}>{tab}</TRPCProxyContext.Provider>
    </QueryClientProvider>,
  );
  return {
    refreshed,
    refuse: (name: string) => {
      const mutation = expectDefined(captured[name]);
      mutation.mutationFn.mockRejectedValueOnce(new Error(ADMIN_RECORD_CHANGED_MESSAGE));
      return mutation;
    },
  };
}

async function expectListRefresh(refreshed: { mock: { calls: unknown[][] } }, list: string[]) {
  await waitFor(() => {
    expect(toast.error).toHaveBeenCalledWith(LIST_REFRESHED);
  });
  expect(refreshed.mock.calls).toContainEqual([{ queryKey: [list] }]);
}

describe("One-click admin actions on a changed record", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("closes the deactivation window and refreshes the users", async () => {
    const user = userEvent.setup();
    const { refuse, refreshed } = renderTab(<UsersTab users={[USER]} groups={[GROUP]} />);
    const deactivate = refuse("admin.deactivateUser");
    await user.click(screen.getByRole("button", { name: "More actions for Stone Alice" }));
    await user.click(screen.getByRole("menuitem", { name: "Deactivate Stone Alice" }));
    const confirm = await screen.findByRole("alertdialog");
    await user.click(within(confirm).getByRole("button", { name: /deactivate/i }));

    await expectListRefresh(refreshed, ["admin", "snapshot"]);
    expect(deactivate.calls).toEqual([{ userId: "u1", expectedUpdatedAt: VERSION }]);
    await waitFor(() => {
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    });
  });

  it("refreshes the groups after a refused restore", async () => {
    const user = userEvent.setup();
    const { refuse, refreshed } = renderTab(
      <GroupsTab groups={[GROUP]} users={[]} products={[]} />,
    );
    refuse("admin.saveReportingGroup");
    await user.selectOptions(screen.getByLabelText("Filter by archive status"), "archived");
    await user.click(screen.getByRole("button", { name: /restore.*Alpha/i }));

    await expectListRefresh(refreshed, ["admin", "snapshot"]);
  });

  it("refreshes the products after a refused archive", async () => {
    const user = userEvent.setup();
    const { refuse, refreshed } = renderTab(<ProductsTab products={[PRODUCT]} users={[USER]} />);
    refuse("admin.deleteProject");
    await user.click(screen.getByTestId("product-row-menu-p1"));
    await user.click(await screen.findByTestId("archive-product-p1"));
    const confirm = await screen.findByRole("alertdialog");
    await user.click(within(confirm).getByRole("button", { name: /archive/i }));

    await expectListRefresh(refreshed, ["admin", "snapshot"]);
  });

  it("refreshes the activities after a refused archive", async () => {
    const user = userEvent.setup();
    const { refuse, refreshed } = renderTab(
      <ActivitiesTab groups={[GROUP]} users={[]} products={[]} />,
    );
    refuse("projectActivity.archive");
    await user.click(await screen.findByRole("button", { name: "More actions for Old Activity" }));
    await user.click(await screen.findByTestId("archive-activity-a1"));
    const confirm = await screen.findByRole("alertdialog");
    await user.click(within(confirm).getByRole("button", { name: /archive/i }));

    await expectListRefresh(refreshed, ["projectActivity", "list"]);
  });

  it("keeps the typed activity when the fresh one cannot be read", async () => {
    const user = userEvent.setup();
    const listActivities = vi.fn<() => unknown>(() => [ACTIVITY]);
    const { refuse } = renderTab(
      <ActivitiesTab groups={[GROUP]} users={[]} products={[]} />,
      listActivities,
    );
    refuse("projectActivity.update");
    await user.click(await screen.findByRole("button", { name: "Edit Old Activity" }));
    await user.type(screen.getByLabelText("Activity Name"), " typed");
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    listActivities.mockImplementation(() => Promise.reject(new Error("Failed to fetch")));
    await user.click(await screen.findByRole("button", { name: "Show latest data" }));
    const confirm = await screen.findByRole("alertdialog");
    await user.click(within(confirm).getByRole("button", { name: "Show latest data" }));

    expect(
      await screen.findByText("Could not load the latest data. Try again."),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Activity Name")).toHaveValue("Old Activity typed");
  });
});
