import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import type { ProjectActivity } from "@weeklyreport/shared";
import type { ReactNode } from "react";

import { TRPCProxyContext } from "../../../../shared/lib/trpc/trpc-context";
import { type CapturedMutation, createMockTRPC } from "../../../../test-utils/mock-trpc";
import type {
  AdminGroupView,
  AdminProductView,
  AdminUserView,
} from "../../model/admin-types/admin-types";
import { ActivitiesTab } from "../activities-tab";

export const GROUP_ID = "11111111-1111-4111-8111-111111111111";
const OTHER_GROUP_ID = "22222222-2222-4222-8222-222222222222";
export const LEAD_ID = "33333333-3333-4333-8333-333333333333";
export const OTHER_LEAD_ID = "44444444-4444-4444-8444-444444444444";
export const PRODUCT_ID = "55555555-5555-4555-8555-555555555555";
export const ACTIVITY_ID = "66666666-6666-4666-8666-666666666666";

export const group: AdminGroupView = {
  id: GROUP_ID,
  name: "Platform",
  description: null,
  archived: false,
  headUserId: null,
};

export const otherGroup: AdminGroupView = {
  ...group,
  id: OTHER_GROUP_ID,
  name: "Data",
};

const lead: AdminUserView = {
  id: LEAD_ID,
  name: "Alice",
  lastName: "Alice",
  firstName: "Lead",
  middleName: null,
  position: null,
  email: "alice@example.com",
  role: "lead",
  groupId: GROUP_ID,
  department: "Platform",
  isActive: true,
};

const otherGroupLead: AdminUserView = {
  ...lead,
  id: OTHER_LEAD_ID,
  name: "Bob",
  lastName: "Bob",
  email: "bob@example.com",
  groupId: OTHER_GROUP_ID,
  department: "Data",
};

const product: AdminProductView = {
  id: PRODUCT_ID,
  name: "Checkout",
  leadOwnerId: LEAD_ID,
  stages: [],
  status: "active",
};

export const activity: ProjectActivity = {
  id: ACTIVITY_ID,
  name: "Onboarding Revamp",
  groupId: GROUP_ID,
  linkedProducts: [{ productId: PRODUCT_ID, productName: "Checkout" }],
  jiraAccounts: ["ACME"],
  archived: false,
  leadIds: [],
};

function mockActivitiesTRPC(activities: ProjectActivity[]) {
  return createMockTRPC([
    { path: ["projectActivity", "list"], query: activities },
    { path: ["projectActivity", "create"], mutation: true },
    { path: ["projectActivity", "update"], mutation: true },
    { path: ["projectActivity", "archive"], mutation: true },
    { path: ["projectActivity", "attachLead"], mutation: true },
    { path: ["projectActivity", "detachLead"], mutation: true },
  ]);
}

function providersFor(proxy: ReturnType<typeof createMockTRPC>["proxy"]) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return ({ children }: { readonly children: ReactNode }) => (
    <QueryClientProvider client={qc}>
      <TRPCProxyContext.Provider value={proxy}>{children}</TRPCProxyContext.Provider>
    </QueryClientProvider>
  );
}

export function renderTab(opts?: {
  activities?: ProjectActivity[];
  groups?: AdminGroupView[];
  users?: AdminUserView[];
}): { captured: Record<string, CapturedMutation> } {
  const { proxy, captured } = mockActivitiesTRPC(opts?.activities ?? [activity]);

  render(
    <ActivitiesTab
      groups={opts?.groups ?? [group, otherGroup]}
      users={opts?.users ?? [lead, otherGroupLead]}
      products={[product]}
    />,
    { wrapper: providersFor(proxy) },
  );

  return { captured };
}
