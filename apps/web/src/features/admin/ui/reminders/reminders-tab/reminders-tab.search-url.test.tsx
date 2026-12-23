// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { TRPCProxyContext } from "../../../../../shared/lib/trpc/trpc-context";
import { createMockTRPC } from "../../../../../test-utils/mock-trpc";
import type { AdminReminderPolicyView } from "../../../model/admin-types/admin-types";
import { RemindersTab } from "./reminders-tab";

const navigation = vi.hoisted(() => ({
  search: "",
  replace: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin",
  useRouter: () => ({ replace: navigation.replace }),
  useSearchParams: () => new URLSearchParams(navigation.search),
}));

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

const deadlinePolicy: AdminReminderPolicyView = {
  id: "b0000000-0000-4000-8000-000000000001",
  kind: "deadline",
  offsetMinutes: -1440,
  timezone: "Europe/Moscow",
  audience: "lead-with-draft",
  active: true,
  validFrom: new Date("2026-05-01T12:00:00.000Z"),
  validUntil: null,
};

const escalationPolicy: AdminReminderPolicyView = {
  ...deadlinePolicy,
  id: "b0000000-0000-4000-8000-000000000002",
  kind: "escalation",
  offsetMinutes: 120,
  audience: "head-of-late",
  active: false,
};

function renderReminders() {
  const { proxy } = createMockTRPC([
    { path: ["admin", "snapshot"] },
    { path: ["admin", "getSettings"] },
    { path: ["admin", "getOrganization"] },
    { path: ["org", "getPublic"] },
    { path: ["auth", "me"] },
    { path: ["admin", "savePolicy"], mutation: true },
    { path: ["admin", "removePolicy"], mutation: true },
    { path: ["weeklyReport", "get"] },
  ]);
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  function Wrapper({ children }: { readonly children: ReactNode }) {
    return (
      <QueryClientProvider client={qc}>
        <TRPCProxyContext.Provider value={proxy}>{children}</TRPCProxyContext.Provider>
      </QueryClientProvider>
    );
  }
  render(
    <RemindersTab
      policies={[deadlinePolicy, escalationPolicy]}
      derivedRulesByPolicyId={{}}
      executions={[]}
      defaultTimezone="Europe/Moscow"
    />,
    { wrapper: Wrapper },
  );
}

describe("RemindersTab — search address", () => {
  beforeEach(() => {
    navigation.search = "";
    navigation.replace.mockReset();
  });

  it("restores and writes the search query in the page address", () => {
    navigation.search = "tab=reminders&remindersSearch=24+hours";
    renderReminders();

    expect(screen.getByTestId(`policy-row-${deadlinePolicy.id}`)).toBeInTheDocument();
    expect(screen.queryByTestId(`policy-row-${escalationPolicy.id}`)).not.toBeInTheDocument();
    const search = screen.getByLabelText("Search reminders");
    expect(search).toHaveValue("24 hours");

    fireEvent.change(search, { target: { value: "2 hours after" } });

    expect(screen.getByTestId(`policy-row-${escalationPolicy.id}`)).toBeInTheDocument();
    expect(screen.queryByTestId(`policy-row-${deadlinePolicy.id}`)).not.toBeInTheDocument();
    const call = navigation.replace.mock.calls.at(-1);
    const url = String(call?.[0]);
    expect(new URLSearchParams(url.slice("/admin?".length)).get("remindersSearch")).toBe(
      "2 hours after",
    );
  });
});
