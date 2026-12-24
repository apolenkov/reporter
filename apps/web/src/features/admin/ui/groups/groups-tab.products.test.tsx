import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";

import { TRPCProxyContext } from "../../../../shared/lib/trpc/trpc-context";
import { expectDefined } from "../../../../test-utils/expect-defined.js";
import { createMockTRPC } from "../../../../test-utils/mock-trpc";
import type { AdminGroupView, AdminProductView } from "../../model/admin-types/admin-types";
import { GroupsTab } from "./groups-tab";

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

const GROUP: AdminGroupView = {
  id: "g-1",
  name: "Alpha Group",
  description: null,
  archived: false,
  headUserId: null,
};

const product = (id: string, name: string): AdminProductView => ({
  id,
  name,
  leadOwnerId: "u-1",
  stages: [],
  status: "active",
});

// Checkout belongs to the group on the server; Billing belongs to no group.
function renderTab(groups: AdminGroupView[] = [GROUP]) {
  const { proxy, captured } = createMockTRPC([
    { path: ["admin", "saveReportingGroup"], mutation: true },
    { path: ["admin", "archiveReportingGroup"], mutation: true },
    { path: ["admin", "attachProductToGroup"], mutation: true },
    { path: ["admin", "detachProductFromGroup"], mutation: true },
    {
      path: ["admin", "listGroupProducts"],
      query: [{ id: "p-1", name: "Checkout", archived: false, leadId: "u-1", leadName: "Lead" }],
    },
    { path: ["admin", "listProductGroupOwnership"], query: [] },
    { path: ["admin", "listProductGroups"] },
    { path: ["admin", "snapshot"] },
    { path: ["admin", "getSettings"] },
    { path: ["admin", "getOrganization"] },
    { path: ["org", "getPublic"] },
    { path: ["auth", "me"] },
    { path: ["weeklyReport", "get"] },
  ]);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <TRPCProxyContext.Provider value={proxy}>
        <GroupsTab
          groups={groups}
          users={[]}
          products={[product("p-1", "Checkout"), product("p-2", "Billing")]}
        />
      </TRPCProxyContext.Provider>
    </QueryClientProvider>,
  );
  const mutation = (name: string) => expectDefined(captured[`admin.${name}`]);
  // The server answers a group save with the stored row.
  mutation("saveReportingGroup").mutationFn.mockImplementation((row) => Promise.resolve(row));
  return {
    save: mutation("saveReportingGroup"),
    attach: mutation("attachProductToGroup"),
    detach: mutation("detachProductFromGroup"),
  };
}

async function openGroup(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("button", { name: "Edit Alpha Group" }));
  return {
    checkout: await screen.findByRole("checkbox", { name: /Checkout/ }),
    billing: screen.getByRole("checkbox", { name: /Billing/ }),
  };
}

describe("GroupsTab products", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("keeps the product in the group when the dialog is cancelled", async () => {
    const user = userEvent.setup();
    const { save, attach, detach } = renderTab();
    const { checkout } = await openGroup(user);
    await user.click(checkout);
    expect(checkout).not.toBeChecked();

    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await user.click(screen.getByRole("button", { name: "Discard" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    const reopened = await openGroup(user);
    expect(reopened.checkout).toBeChecked();
    expect([...save.calls, ...attach.calls, ...detach.calls]).toEqual([]);
  });

  it("sends the group and then every changed product on Save", async () => {
    const user = userEvent.setup();
    const { save, attach, detach } = renderTab();
    const { checkout, billing } = await openGroup(user);
    await user.click(checkout);
    await user.click(billing);
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(save.calls).toHaveLength(1);
    expect(detach.calls).toEqual([{ groupId: "g-1", productId: "p-1" }]);
    expect(attach.calls).toEqual([{ groupId: "g-1", productId: "p-2" }]);
    expect(toast.success).toHaveBeenCalledWith("Group saved");
  });

  it("keeps the choice open when a product is refused and sends it again on Save", async () => {
    const user = userEvent.setup();
    const { attach } = renderTab();
    attach.mutationFn.mockRejectedValueOnce(new Error("Product is already attached to Beta."));
    const { billing } = await openGroup(user);
    await user.click(billing);
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The group is saved, but its product list is not complete. Продукт уже привязан к группе Beta.",
    );
    expect(toast.error).not.toHaveBeenCalled();
    expect(billing).toBeChecked();

    await user.click(await screen.findByRole("button", { name: "Save changes" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(attach.calls).toHaveLength(2);
  });

  it("shows the last-active-group refusal at the archived checkbox", async () => {
    document.cookie = "NEXT_LOCALE=en";
    onTestFinished(() => {
      document.cookie = "NEXT_LOCALE=; max-age=0";
    });
    const user = userEvent.setup();
    const { save } = renderTab([GROUP, { ...GROUP, id: "g-2", name: "Beta Group" }]);
    save.mutationFn.mockRejectedValueOnce(
      new Error(
        "The last active reporting group cannot be archived. Create or restore another group first.",
      ),
    );
    await user.click(screen.getByRole("button", { name: "Edit Alpha Group" }));

    const archived = await screen.findByRole("checkbox", { name: /Archived/ });
    await user.click(archived);
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() => {
      expect(archived).toHaveAttribute("aria-invalid", "true");
    });
    expect(archived).toHaveAttribute("aria-describedby", "group-archived-error");
    expect(archived).toHaveAccessibleDescription(
      "The last active reporting group cannot be archived. Create or restore another group first.",
    );
    expect(screen.getAllByRole("alert")).toHaveLength(1);
  });

  it("sends no product when the group itself is refused", async () => {
    const user = userEvent.setup();
    const { save, attach } = renderTab();
    save.mutationFn.mockRejectedValueOnce(new Error("Failed to fetch"));
    const { billing } = await openGroup(user);
    await user.click(billing);
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Could not save the group");
    expect(attach.calls).toEqual([]);
    expect(billing).toBeChecked();
  });
});
