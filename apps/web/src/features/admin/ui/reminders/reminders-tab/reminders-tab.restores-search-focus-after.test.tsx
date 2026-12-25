import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { TRPCProxyContext } from "../../../../../shared/lib/trpc/trpc-context";
import { expectDefined } from "../../../../../test-utils/expect-defined.js";
import { createMockTRPC } from "../../../../../test-utils/mock-trpc";
import type {
  AdminReminderExecutionView,
  AdminReminderPolicyView,
  AdminReminderView,
} from "../../../model/admin-types/admin-types";
import { RemindersTab } from "./reminders-tab";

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

const toastSuccess: (...args: unknown[]) => void = vi.fn();
const toastError: (...args: unknown[]) => void = vi.fn();
const toastInfo: (...args: unknown[]) => void = vi.fn();

vi.mock("sonner", () => ({
  toast: {
    success: (...args: unknown[]) => {
      toastSuccess(...args);
    },
    error: (...args: unknown[]) => {
      toastError(...args);
    },
    info: (...args: unknown[]) => {
      toastInfo(...args);
    },
  },
}));

const policyDeadline: AdminReminderPolicyView = {
  id: "b0000000-0000-4000-8000-000000000001",
  kind: "deadline",
  offsetMinutes: -1440,
  timezone: "Europe/Moscow",
  audience: "lead-with-draft",
  active: true,
  validFrom: new Date("2026-05-01T12:34:56.789Z"),
  validUntil: null,
};

const policyEscalation: AdminReminderPolicyView = {
  id: "b0000000-0000-4000-8000-000000000002",
  kind: "escalation",
  offsetMinutes: 120,
  timezone: "Europe/Moscow",
  audience: "head-of-late",
  active: false,
  validFrom: new Date("2026-05-01T09:12:34.567+03:00"),
  validUntil: new Date("2026-12-31T23:59:59.999Z"),
};

// Far-future fire time so the next-send line is deterministic whatever day the
// suite runs.
const futureRule: AdminReminderView = {
  policyId: policyDeadline.id,
  fireAt: new Date("2099-05-07T10:00:00.000Z"),
  active: true,
};

function renderTab(args?: {
  policies?: AdminReminderPolicyView[];
  derivedRulesByPolicyId?: Record<string, AdminReminderView[]>;
  executions?: AdminReminderExecutionView[];
  defaultTimezone?: string;
}) {
  const { proxy, captured } = createMockTRPC([
    { path: ["admin", "snapshot"] },
    { path: ["admin", "getSettings"] },
    // invalidateAdmin() touches these caches on a successful save/remove, so
    // they must be registered or the onSuccess handler throws before the toast.
    { path: ["admin", "getOrganization"] },
    { path: ["org", "getPublic"] },
    { path: ["auth", "me"] },
    { path: ["admin", "savePolicy"], mutation: true },
    { path: ["admin", "removePolicy"], mutation: true },
    { path: ["weeklyReport", "get"] },
  ]);

  expectDefined(captured["admin.savePolicy"]).mutationFn.mockResolvedValue(undefined);
  expectDefined(captured["admin.removePolicy"]).mutationFn.mockResolvedValue({
    success: true,
  });

  const policies = args?.policies ?? [policyDeadline, policyEscalation];
  const derivedRulesByPolicyId = args?.derivedRulesByPolicyId ?? {
    [policyDeadline.id]: [futureRule],
    [policyEscalation.id]: [],
  };
  const executions = args?.executions ?? [];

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

  const result = render(
    <RemindersTab
      policies={policies}
      derivedRulesByPolicyId={derivedRulesByPolicyId}
      executions={executions}
      defaultTimezone={args?.defaultTimezone ?? "Europe/Moscow"}
    />,
    { wrapper: Wrapper },
  );
  return { ...result, captured };
}

describe("RemindersTab — add / edit form", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it.each(["Cancel", "Save changes"])(
    "restores search focus after %s when edited row is filtered out",
    async (action) => {
      const user = userEvent.setup();
      const { captured } = renderTab();
      await user.click(screen.getByTestId(`edit-${policyDeadline.id}`));
      const search = screen.getByLabelText(/Search reminders/i);
      await user.type(search, "head");
      await user.click(screen.getByRole("button", { name: action }));
      await waitFor(() => {
        expect(screen.queryByTestId("policy-form")).not.toBeInTheDocument();
      });
      expect(screen.queryByTestId(`edit-${policyDeadline.id}`)).not.toBeInTheDocument();
      expect(search).toHaveFocus();
      expect(expectDefined(captured["admin.savePolicy"]).mutationFn).toHaveBeenCalledTimes(
        action === "Cancel" ? 0 : 1,
      );
    },
  );

  it("never persists the invalid deadline→head-of-late pair from a fresh form", async () => {
    const user = userEvent.setup();
    // Org default audience no longer reaches the pairing. A fresh reminder
    // always starts from a valid preset.
    const { captured } = renderTab({
      policies: [],
      derivedRulesByPolicyId: {},
    });

    await user.click(screen.getByTestId("policy-save-button"));

    const savePolicyEntry = expectDefined(captured["admin.savePolicy"]);
    await waitFor(() => {
      expect(savePolicyEntry.mutationFn).toHaveBeenCalledTimes(1);
    });
    const arg = savePolicyEntry.mutationFn.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(arg.kind).toBe("deadline");
    expect(arg.audience).toBe("lead-with-draft");
    expect(`${arg.kind as string}→${arg.audience as string}`).not.toBe("deadline→head-of-late");
  });

  it("prefills the Advanced timezone from org defaults on a fresh form", () => {
    renderTab({
      policies: [],
      derivedRulesByPolicyId: {},
      defaultTimezone: "Asia/Yekaterinburg",
    });
    const tzSelect = screen.getByLabelText<HTMLSelectElement>(/Timezone/i);
    expect(tzSelect.value).toBe("Asia/Yekaterinburg");
  });

  it("keeps timezone + validity inside a default-collapsed Advanced section", () => {
    renderTab({ policies: [], derivedRulesByPolicyId: {} });
    const advanced = screen.getByTestId("reminder-advanced");
    expect(advanced).not.toHaveAttribute("open");
    // The controls still exist in the DOM (just collapsed).
    expect(within(advanced).getByLabelText(/Timezone/i)).toBeInTheDocument();
    expect(within(advanced).getByLabelText(/Valid from/i)).toBeInTheDocument();
  });

  it("disables Save with the reversed-range reason when validUntil < validFrom", async () => {
    const user = userEvent.setup();
    const { captured } = renderTab({
      policies: [],
      derivedRulesByPolicyId: {},
    });

    expect(screen.getByTestId("policy-form")).toBeInTheDocument();

    await user.click(screen.getByRole("checkbox", { name: /forever \(no end date\)/i }));
    const validFrom = screen.getByLabelText<HTMLInputElement>(/Valid from/i);
    const validUntil = screen.getByLabelText<HTMLInputElement>(
      /^policy-valid-until$|^Valid until$/i,
    );

    const fromIso = validFrom.value;
    const before = new Date(fromIso);
    before.setUTCDate(before.getUTCDate() - 1);
    const beforeIso = before.toISOString().slice(0, 10);

    await user.clear(validUntil);
    await user.type(validUntil, beforeIso);

    expect(screen.getByTestId("policy-validity-hint")).toHaveTextContent(
      "End date must be on or after start date",
    );
    expect(screen.getByTestId("policy-save-button")).toBeDisabled();
    expect(expectDefined(captured["admin.savePolicy"]).mutationFn).not.toHaveBeenCalled();
  });

  it("allows a same-day validity window (inclusive end)", async () => {
    const user = userEvent.setup();
    const { captured } = renderTab({
      policies: [],
      derivedRulesByPolicyId: {},
    });

    await user.click(screen.getByRole("checkbox", { name: /forever \(no end date\)/i }));
    const validFrom = screen.getByLabelText<HTMLInputElement>(/Valid from/i);
    const validUntil = screen.getByLabelText<HTMLInputElement>(
      /^policy-valid-until$|^Valid until$/i,
    );

    await user.clear(validUntil);
    await user.type(validUntil, validFrom.value);

    expect(screen.queryByTestId("policy-validity-hint")).toBeNull();
    await user.click(screen.getByTestId("policy-save-button"));

    const savePolicyEntry = expectDefined(captured["admin.savePolicy"]);
    await waitFor(() => {
      expect(savePolicyEntry.mutationFn).toHaveBeenCalledTimes(1);
    });
    const arg = savePolicyEntry.mutationFn.mock.calls[0]?.[0] as {
      validFrom: Date;
      validUntil: Date | null;
    };
    expect(arg.validUntil).toEqual(arg.validFrom);
  });

  it("disables Save with the missing-start reason when Valid from is cleared", async () => {
    const user = userEvent.setup();
    const { captured } = renderTab({
      policies: [],
      derivedRulesByPolicyId: {},
    });

    const validFrom = screen.getByLabelText<HTMLInputElement>(/Valid from/i);
    await user.clear(validFrom);

    expect(validFrom.value).toBe("");
    expect(screen.getByTestId("policy-validity-hint")).toHaveTextContent("Start date is required");
    expect(screen.getByTestId("policy-save-button")).toBeDisabled();
    expect(expectDefined(captured["admin.savePolicy"]).mutationFn).not.toHaveBeenCalled();
  });

  it("disables Save with the missing-end reason when forever is unchecked", async () => {
    const user = userEvent.setup();
    const { captured } = renderTab({
      policies: [],
      derivedRulesByPolicyId: {},
    });

    expect(screen.getByTestId("policy-form")).toBeInTheDocument();

    await user.click(screen.getByRole("checkbox", { name: /forever \(no end date\)/i }));
    const validUntil = screen.getByLabelText<HTMLInputElement>(
      /^policy-valid-until$|^Valid until$/i,
    );

    // The end-date input stays empty — no fabricated today — so Save stays
    // blocked until the admin deliberately picks a date.
    expect(validUntil.value).toBe("");
    expect(screen.getByTestId("policy-validity-hint")).toHaveTextContent("End date is required");
    expect(screen.getByTestId("policy-save-button")).toBeDisabled();
    expect(expectDefined(captured["admin.savePolicy"]).mutationFn).not.toHaveBeenCalled();
  });
});

describe("RemindersTab — permanent delete", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("keeps Delete as a destructive menu item", async () => {
    const user = userEvent.setup();
    renderTab();
    await user.click(screen.getByTestId(`policy-menu-${policyDeadline.id}`));
    const item = screen.getByTestId(`remove-${policyDeadline.id}`);
    expect(item).toHaveAttribute("data-variant", "destructive");
    expect(item).toHaveAccessibleName("Delete");
  });

  it("warns that delete is permanent and calls removePolicy", async () => {
    const user = userEvent.setup();
    const { captured } = renderTab();

    await user.click(screen.getByTestId(`policy-menu-${policyDeadline.id}`));
    await user.click(screen.getByTestId(`remove-${policyDeadline.id}`));

    const dialog = screen.getByRole("alertdialog");
    expect(within(dialog).getByText(/Delete reminder\?/i)).toBeInTheDocument();
    expect(within(dialog).getByText(/permanently deletes the reminder/i)).toBeInTheDocument();
    // Preview uses the plain timing + recipient line, not the jargon headline.
    expect(within(dialog).getByText(/24 hours before deadline/)).toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: /^delete$/i }));
    const removePolicyEntry = expectDefined(captured["admin.removePolicy"]);
    await waitFor(() => {
      expect(removePolicyEntry.mutationFn).toHaveBeenCalledTimes(1);
    });
    expect(removePolicyEntry.mutationFn.mock.calls[0]?.[0]).toEqual({
      id: policyDeadline.id,
    });
    expect(toastSuccess).toHaveBeenCalledWith("Reminder deleted");
  });
});

describe("RemindersTab — copy says 'Reminder', never 'policy'", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders Reminder copy across shell, form and dialog — never 'policy'", async () => {
    const user = userEvent.setup();
    renderTab();

    expect(screen.getByText("Reminders")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Add reminder/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/Search reminders/i)).toBeInTheDocument();

    // Mount the copy-heavy surfaces too: the add form and the delete dialog.
    await user.click(screen.getByTestId("new-policy-button"));
    expect(screen.getByTestId("policy-form")).toBeInTheDocument();
    await user.click(screen.getByTestId(`policy-menu-${policyDeadline.id}`));
    await user.click(screen.getByTestId(`remove-${policyDeadline.id}`));
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();

    // Visible text — no "polic" anywhere on screen (testids are not text).
    expect(document.body.textContent.toLowerCase()).not.toContain("polic");

    // User-facing attribute copy (aria-label / placeholder / title) is read by
    // assistive tech but excluded from textContent — sweep it too.
    const attrCopy = Array.from(document.body.querySelectorAll("*"))
      .flatMap((el) => [
        el.getAttribute("aria-label"),
        el.getAttribute("placeholder"),
        el.getAttribute("title"),
      ])
      .filter((v): v is string => v !== null)
      .join(" ")
      .toLowerCase();
    expect(attrCopy).not.toContain("polic");
  });

  it("uses 'reminder' copy in the empty state, never 'policy'", () => {
    renderTab({ policies: [], derivedRulesByPolicyId: {} });
    fireEvent.click(screen.getByRole("button", { name: /^cancel$/i }));
    const empty = screen.getByTestId("reminders-empty-state");
    expect(empty.textContent.toLowerCase()).not.toContain("polic");
  });
});
