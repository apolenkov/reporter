import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, type RenderResult, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";

import { TRPCProxyContext } from "../../../../shared/lib/trpc/trpc-context";
import { type CapturedMutation, createMockTRPC } from "../../../../test-utils/mock-trpc";
import type { AdminProductView, AdminUserView } from "../../model/admin-types/admin-types";
import { ProductsTab } from "../products-tab/products-tab";

export const LEAD_ID = "u-lead-1";

export const INACTIVE_LEAD_ID = "u-lead-inactive";

export const PRODUCT_ID = "p-product-1";

export const SECOND_PRODUCT_ID = "p-product-2";

export const mockLead: AdminUserView = {
  id: LEAD_ID,
  name: "Alice",
  lastName: "Alice",
  firstName: "Lead",
  middleName: null,
  position: null,
  email: "alice@example.com",
  role: "lead",
  groupId: "g1",
  department: "Engineering",
  isActive: true,
};

export const inactiveLead: AdminUserView = {
  ...mockLead,
  id: INACTIVE_LEAD_ID,
  name: "Bob",
  lastName: "Bob",
  isActive: false,
};

export const mockProduct: AdminProductView = {
  id: PRODUCT_ID,
  name: "Test Product",
  leadOwnerId: LEAD_ID,
  stages: [],
  status: "active",
};

export const secondProduct: AdminProductView = {
  ...mockProduct,
  id: SECOND_PRODUCT_ID,
  name: "Second Product",
};

interface RenderTabResult extends RenderResult {
  readonly captured: Record<string, CapturedMutation>;
}

interface RenderTabOptions {
  readonly products?: AdminProductView[];
  readonly users?: AdminUserView[];
  readonly productFilter?: string | null;
  readonly countsError?: boolean;
  readonly counts?:
    readonly { readonly projectId: string; readonly count: number }[] | Promise<unknown>;
  readonly fetchOwnership?: () => unknown;
}

function buildTabRoutes(opts?: RenderTabOptions) {
  return [
    {
      path: ["admin", "listStageAssignmentCounts"],
      query: opts?.countsError ? Promise.reject(new Error("counts failed")) : (opts?.counts ?? []),
    },
    {
      path: ["admin", "listProductGroupOwnership"],
      query: opts?.fetchOwnership ?? [],
    },
    { path: ["admin", "saveProject"], mutation: true },
    { path: ["admin", "deleteProject"], mutation: true },
    // Minimal stubs for other admin paths that invalidateAdmin may touch.
    { path: ["admin", "snapshot"] },
    { path: ["admin", "getSettings"] },
    { path: ["admin", "getOrganization"] },
    { path: ["org", "getPublic"] },
    { path: ["auth", "me"] },
    { path: ["weeklyReport", "get"] },
  ];
}

function createTabQueryClient() {
  return new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
}

// Passed to render() as an option, never used as a JSX tag, so the name stays lower-case.
function withTabProviders(qc: QueryClient, proxy: ReturnType<typeof createMockTRPC>["proxy"]) {
  return function withProviders({ children }: { readonly children: ReactNode }) {
    return (
      <QueryClientProvider client={qc}>
        <TRPCProxyContext.Provider value={proxy}>{children}</TRPCProxyContext.Provider>
      </QueryClientProvider>
    );
  };
}

export function renderTab(opts?: RenderTabOptions): RenderTabResult {
  const { proxy, captured } = createMockTRPC(buildTabRoutes(opts));
  const result = render(
    <ProductsTab
      products={opts?.products ?? [mockProduct]}
      users={opts?.users ?? [mockLead]}
      productFilter={opts?.productFilter ?? null}
    />,
    { wrapper: withTabProviders(createTabQueryClient(), proxy) },
  );
  return { ...result, captured };
}

export function openAddAndPickLead(): void {
  const header = within(screen.getByTestId("products-tab-header"));
  fireEvent.click(header.getByRole("button", { name: /add product/i }));
  fireEvent.change(screen.getByLabelText(/^reporter$/i), {
    target: { value: LEAD_ID },
  });
  fireEvent.change(screen.getByLabelText(/product name/i), {
    target: { value: "New Product" },
  });
}
