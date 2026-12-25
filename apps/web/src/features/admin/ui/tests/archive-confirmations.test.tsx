import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import type { ReactElement } from "react";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { TRPCProxyContext } from "../../../../shared/lib/trpc/trpc-context";
import { expectDefined } from "../../../../test-utils/expect-defined";
import { type CapturedMutation, createMockTRPC } from "../../../../test-utils/mock-trpc";
import type {
  AdminGroupView,
  AdminProductView,
  AdminUserView,
} from "../../model/admin-types/admin-types";
import { ActivitiesTab } from "../activities-tab";
import { GroupsTab } from "../groups/groups-tab";
import { ProductsTab } from "../products-tab/products-tab";

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ replace: () => undefined, push: () => undefined }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

const GROUP: AdminGroupView = {
  id: "g1",
  name: "Alpha",
  description: null,
  archived: false,
  headUserId: null,
};
const OTHER_GROUP: AdminGroupView = { ...GROUP, id: "g2", name: "Beta" };
const LEAD: AdminUserView = {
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
};
const PRODUCT: AdminProductView = {
  id: "p1",
  name: "Checkout",
  leadOwnerId: "u1",
  stages: [],
  status: "active",
};
const ACTIVITY = {
  id: "a1",
  name: "On-call",
  groupId: "g1",
  linkedProducts: [],
  jiraAccounts: [],
  archived: false,
  leadIds: [],
};

const MUTATIONS = [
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

function renderTab(tab: ReactElement): Record<string, CapturedMutation> {
  const { proxy, captured } = createMockTRPC([
    ...MUTATIONS.map((name) => ({ path: name.split("."), mutation: true })),
    ...CACHES.map((name) => ({ path: name.split(".") })),
    { path: ["admin", "listGroupProducts"], query: [] },
    { path: ["admin", "listProductGroupOwnership"], query: [] },
    { path: ["admin", "listStageAssignmentCounts"], query: [] },
    { path: ["admin", "listProductGroups"], query: [] },
    { path: ["projectActivity", "list"], query: [ACTIVITY] },
  ]);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <TRPCProxyContext.Provider value={proxy}>{tab}</TRPCProxyContext.Provider>
    </QueryClientProvider>,
  );
  return captured;
}

const CASES = [
  {
    label: "a group",
    tab: <GroupsTab groups={[GROUP, OTHER_GROUP]} users={[]} products={[]} />,
    mutation: "admin.archiveReportingGroup",
    name: "Alpha",
    says: "Existing users keep the group, but new users cannot select it.",
    refusal: "Could not archive the group",
  },
  {
    label: "a product",
    tab: <ProductsTab products={[PRODUCT]} users={[LEAD]} />,
    mutation: "admin.deleteProject",
    name: "Checkout",
    says: "The product will disappear from active forms and dashboards until restored.",
    refusal: "Failed to archive product",
  },
  {
    label: "an activity",
    tab: <ActivitiesTab groups={[GROUP]} users={[]} products={[]} />,
    mutation: "projectActivity.archive",
    name: "On-call",
    says: "The activity will disappear from reporter forms until restored.",
    refusal: "Failed to archive activity",
  },
] as const;

describe.each(CASES)("archiving $label", ({ tab, mutation, name, says, refusal }) => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  async function askToArchive(user: UserEvent) {
    await user.click(await screen.findByRole("button", { name: `More actions for ${name}` }));
    await user.click(await screen.findByRole("menuitem", { name: /^Archive/u }));
    return screen.findByRole("alertdialog");
  }

  async function openConfirmation() {
    const user = userEvent.setup();
    const captured = renderTab(tab);
    const dialog = await askToArchive(user);
    return { user, archive: expectDefined(captured[mutation]), dialog };
  }

  it("says what will happen and sends nothing after Cancel", async () => {
    const { user, archive, dialog } = await openConfirmation();

    expect(dialog).toHaveAccessibleDescription(new RegExp(name, "u"));
    expect(dialog).toHaveTextContent(says);
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));

    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(archive.calls).toEqual([]);
  });

  it("stays open until the server answers", async () => {
    const { user, archive, dialog } = await openConfirmation();
    const answer = Promise.withResolvers<unknown>();
    archive.mutationFn.mockReturnValue(answer.promise);
    await user.click(within(dialog).getByRole("button", { name: "Archive" }));

    expect(await within(dialog).findByRole("button", { name: "Archiving…" })).toBeDisabled();
    answer.resolve({ success: true });

    await waitFor(() => {
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    });
    expect(archive.calls).toHaveLength(1);
  });

  it("keeps the reason of a refusal in the window and sends again on Retry", async () => {
    const { user, archive, dialog } = await openConfirmation();
    archive.mutationFn.mockRejectedValueOnce(new Error("Refused"));
    archive.mutationFn.mockResolvedValueOnce({ success: true });
    await user.click(within(dialog).getByRole("button", { name: "Archive" }));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(refusal);
    expect(toast.error).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole("button", { name: "Retry" }));

    await waitFor(() => {
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    });
    expect(archive.calls).toHaveLength(2);
  });

  it("forgets the reason once the window is cancelled", async () => {
    const { user, archive, dialog } = await openConfirmation();
    archive.mutationFn.mockRejectedValueOnce(new Error("Refused"));
    await user.click(within(dialog).getByRole("button", { name: "Archive" }));
    await within(dialog).findByRole("alert");

    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    const reopened = await askToArchive(user);

    expect(within(reopened).queryByRole("alert")).not.toBeInTheDocument();
  });
});
