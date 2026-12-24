import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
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

  it("does not reset a modified auto-open draft from the disabled header action", async () => {
    const user = userEvent.setup();
    renderTab({ policies: [], derivedRulesByPolicyId: {} });

    const offsetInput = screen.getByLabelText<HTMLInputElement>(/reminder offset amount/i);
    await user.clear(offsetInput);
    await user.type(offsetInput, "3");
    expect(offsetInput).toHaveValue(3);

    const newReminderButton = screen.getByTestId("new-policy-button");
    expect(newReminderButton).toBeDisabled();
    await user.click(newReminderButton);

    expect(screen.getByTestId("policy-form")).toBeInTheDocument();
    expect(offsetInput).toHaveValue(3);
  });

  it("locks the submitted reminder draft until its save succeeds", async () => {
    const user = userEvent.setup();
    const { captured } = renderTab();
    const savePolicyEntry = expectDefined(captured["admin.savePolicy"]);
    const pendingSave = Promise.withResolvers<unknown>();
    savePolicyEntry.mutationFn.mockReturnValue(pendingSave.promise);

    await user.click(screen.getByTestId(`edit-${policyDeadline.id}`));
    const offsetInput = screen.getByLabelText<HTMLInputElement>(/reminder offset amount/i);
    await user.click(screen.getByTestId("policy-save-button"));
    await waitFor(() => {
      expect(savePolicyEntry.mutationFn).toHaveBeenCalledOnce();
    });

    await waitFor(() => {
      expect(offsetInput).toBeDisabled();
    });
    expect(screen.getByLabelText(/Reminder type/i)).toBeDisabled();
    expect(screen.getByLabelText(/reminder offset unit/i)).toBeDisabled();
    expect(screen.getByLabelText(/before or after deadline/i)).toBeDisabled();
    expect(screen.getByLabelText(/Timezone/i)).toBeDisabled();
    expect(screen.getByLabelText(/Valid from/i)).toBeDisabled();
    expect(screen.getByRole("checkbox", { name: "Active" })).toBeDisabled();
    expect(screen.getByTestId("policy-save-button")).toBeDisabled();
    expect(screen.getByTestId("new-policy-button")).toBeDisabled();

    await user.click(screen.getByTestId(`edit-${policyEscalation.id}`));
    expect(offsetInput).toHaveValue(24);

    pendingSave.resolve(undefined);
    await waitFor(() => {
      expect(screen.queryByTestId("policy-form")).not.toBeInTheDocument();
    });
    expect(screen.getByTestId(`edit-${policyDeadline.id}`)).toHaveFocus();
  });

  it("re-enables the same reminder draft when its save fails", async () => {
    const user = userEvent.setup();
    const { captured } = renderTab({ policies: [policyDeadline] });
    const savePolicyEntry = expectDefined(captured["admin.savePolicy"]);
    const pendingSave = Promise.withResolvers<unknown>();
    savePolicyEntry.mutationFn.mockReturnValue(pendingSave.promise);

    await user.click(screen.getByTestId(`edit-${policyDeadline.id}`));
    const offsetInput = screen.getByLabelText<HTMLInputElement>(/reminder offset amount/i);
    await user.clear(offsetInput);
    await user.type(offsetInput, "3");
    await user.click(screen.getByTestId("policy-save-button"));
    await waitFor(() => {
      expect(offsetInput).toBeDisabled();
    });

    pendingSave.reject(new Error("save failed"));

    await waitFor(() => {
      expect(offsetInput).not.toBeDisabled();
    });
    expect(offsetInput).toHaveValue(3);
    expect(screen.getByTestId("policy-save-button")).not.toBeDisabled();
    expect(screen.getByTestId("new-policy-button")).not.toBeDisabled();
    expect(toastError).toHaveBeenCalledWith("Failed to save reminder");
  });

  it("keeps the editor locked until its own save succeeds after a faster row toggle", async () => {
    const user = userEvent.setup();
    const { captured } = renderTab();
    const savePolicyEntry = expectDefined(captured["admin.savePolicy"]);
    const editorSave = Promise.withResolvers<unknown>();
    const toggleSave = Promise.withResolvers<unknown>();
    savePolicyEntry.mutationFn
      .mockReturnValueOnce(editorSave.promise)
      .mockReturnValueOnce(toggleSave.promise);

    await user.click(screen.getByTestId(`edit-${policyDeadline.id}`));
    const offsetInput = screen.getByLabelText<HTMLInputElement>(/reminder offset amount/i);
    await user.click(screen.getByTestId("policy-save-button"));
    await waitFor(() => {
      expect(offsetInput).toBeDisabled();
    });

    await user.click(screen.getByTestId(`toggle-${policyEscalation.id}`));
    await waitFor(() => {
      expect(savePolicyEntry.mutationFn).toHaveBeenCalledTimes(2);
    });
    toggleSave.resolve(undefined);

    await waitFor(() => {
      expect(toastSuccess).toHaveBeenCalledTimes(1);
    });
    expect(toastSuccess).toHaveBeenLastCalledWith("Reminder updated");
    expect(offsetInput).toBeDisabled();
    expect(screen.getByTestId("policy-save-button")).toBeDisabled();
    expect(screen.getByTestId("new-policy-button")).toBeDisabled();
    expect(screen.getByTestId("policy-form")).toBeInTheDocument();

    editorSave.resolve(undefined);

    await waitFor(() => {
      expect(screen.queryByTestId("policy-form")).not.toBeInTheDocument();
    });
    expect(toastSuccess).toHaveBeenCalledTimes(2);
    expect(toastSuccess).toHaveBeenLastCalledWith("Reminder updated");
    expect(screen.getByTestId(`edit-${policyDeadline.id}`)).toHaveFocus();
  });

  it("retains the editor draft when its save fails after a faster row toggle", async () => {
    const user = userEvent.setup();
    const { captured } = renderTab();
    const savePolicyEntry = expectDefined(captured["admin.savePolicy"]);
    const editorSave = Promise.withResolvers<unknown>();
    const toggleSave = Promise.withResolvers<unknown>();
    savePolicyEntry.mutationFn
      .mockReturnValueOnce(editorSave.promise)
      .mockReturnValueOnce(toggleSave.promise);

    await user.click(screen.getByTestId(`edit-${policyDeadline.id}`));
    const offsetInput = screen.getByLabelText<HTMLInputElement>(/reminder offset amount/i);
    await user.clear(offsetInput);
    await user.type(offsetInput, "3");
    await user.click(screen.getByTestId("policy-save-button"));
    await waitFor(() => {
      expect(offsetInput).toBeDisabled();
    });

    await user.click(screen.getByTestId(`toggle-${policyEscalation.id}`));
    await waitFor(() => {
      expect(savePolicyEntry.mutationFn).toHaveBeenCalledTimes(2);
    });
    toggleSave.resolve(undefined);

    await waitFor(() => {
      expect(toastSuccess).toHaveBeenCalledTimes(1);
    });
    expect(offsetInput).toBeDisabled();
    expect(screen.getByTestId("new-policy-button")).toBeDisabled();

    editorSave.reject(new Error("editor save failed"));

    await waitFor(() => {
      expect(offsetInput).toBeEnabled();
    });
    expect(screen.getByTestId("policy-form")).toBeInTheDocument();
    expect(offsetInput).toHaveValue(3);
    expect(screen.getByTestId("policy-save-button")).toBeEnabled();
    expect(screen.getByTestId("new-policy-button")).toBeEnabled();
    expect(toastError).toHaveBeenCalledWith("Failed to save reminder");
    expect(toastSuccess).toHaveBeenCalledTimes(1);
  });

  it("seeds the preset selector from the policy on Edit", async () => {
    const user = userEvent.setup();
    renderTab();

    await user.click(screen.getByTestId(`edit-${policyEscalation.id}`));
    const typeSelect = screen.getByLabelText<HTMLSelectElement>(/Reminder type/i);
    expect(typeSelect.value).toBe("escalation-head");
  });

  it("keeps an edited draft mounted when search hides its reminder", async () => {
    const user = userEvent.setup();
    renderTab();

    await user.click(screen.getByTestId(`edit-${policyDeadline.id}`));
    expect(screen.queryByTestId(`policy-row-${policyDeadline.id}`)).not.toBeInTheDocument();
    const form = screen.getByTestId("policy-form");
    const offsetInput = screen.getByLabelText<HTMLInputElement>(/reminder offset amount/i);
    await user.clear(offsetInput);

    await user.type(screen.getByLabelText(/Search reminders/i), "head");

    expect(screen.getByTestId("policy-form")).toBe(form);
    expect(screen.getByLabelText(/reminder offset amount/i)).toBe(offsetInput);
    expect(offsetInput.value).toBe("");
    expect(screen.getByTestId("policy-save-button")).toBeDisabled();
  });

  it("returns focus to the edit trigger after cancelling the inline editor", async () => {
    const user = userEvent.setup();
    renderTab();

    await user.click(screen.getByTestId(`edit-${policyDeadline.id}`));
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    await waitFor(() => {
      expect(screen.getByTestId(`edit-${policyDeadline.id}`)).toHaveFocus();
    });
  });

  it("clearing the offset magnitude does not silently become 0", async () => {
    const user = userEvent.setup();
    const { captured } = renderTab({ policies: [policyDeadline] });

    await user.click(screen.getByTestId(`edit-${policyDeadline.id}`));

    const offsetInput = screen.getByLabelText<HTMLInputElement>(/reminder offset amount/i);
    await user.clear(offsetInput);

    // The raw empty value is kept and an inline error surfaces; Save stays
    // blocked until a deliberate magnitude is entered (no fabricated 0).
    expect(offsetInput.value).toBe("");
    expect(offsetInput).toHaveAttribute("aria-describedby", "policy-offset-minutes-error");
    expect(screen.getByRole("alert")).toHaveTextContent("Enter a non-negative whole number");
    expect(screen.getByRole("alert")).toHaveAttribute("id", "policy-offset-minutes-error");
    expect(screen.getByTestId("policy-save-button")).toBeDisabled();
    expect(expectDefined(captured["admin.savePolicy"]).mutationFn).not.toHaveBeenCalled();
  });

  it("keeps Save blocked when the offset unit changes after the magnitude is cleared", async () => {
    const user = userEvent.setup();
    renderTab({ policies: [policyDeadline] });

    await user.click(screen.getByTestId(`edit-${policyDeadline.id}`));
    const offsetInput = screen.getByLabelText<HTMLInputElement>(/reminder offset amount/i);
    await user.clear(offsetInput);
    expect(screen.getByTestId("policy-save-button")).toBeDisabled();

    await user.selectOptions(screen.getByLabelText(/reminder offset unit/i), "days");
    expect(screen.getByTestId("policy-save-button")).toBeDisabled();
  });

  it.each(["-1", "1.5"])("explains the whole-number rule for offset %j", async (raw) => {
    const user = userEvent.setup();
    const { captured } = renderTab({ policies: [policyEscalation] });
    await user.click(screen.getByTestId(`edit-${policyEscalation.id}`));
    const amount = screen.getByLabelText<HTMLInputElement>(/reminder offset amount/i);
    await user.clear(amount);
    if (raw) await user.type(amount, raw);
    expect(screen.getByRole("alert")).toHaveTextContent("Enter a non-negative whole number");
    expect(screen.getByTestId("policy-save-button")).toBeDisabled();
    expect(expectDefined(captured["admin.savePolicy"]).mutationFn).not.toHaveBeenCalled();
    await user.clear(amount);
    await user.type(amount, "3");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByTestId("policy-save-button")).toBeEnabled();
  });

  it("preserves invalid offset draft through normalized units and direction until valid retype", async () => {
    const user = userEvent.setup();
    const { captured } = renderTab({ policies: [policyEscalation] });
    await user.click(screen.getByTestId(`edit-${policyEscalation.id}`));
    const amount = screen.getByLabelText<HTMLInputElement>(/reminder offset amount/i);
    expect(amount).toHaveValue(2);
    await user.clear(amount);
    for (const unit of ["days", "minutes", "hours"]) {
      await user.selectOptions(screen.getByLabelText(/reminder offset unit/i), unit);
      await user.selectOptions(screen.getByLabelText(/before or after deadline/i), "before");
      expect(amount.value).toBe("");
      expect(amount).toHaveAttribute("aria-invalid", "true");
      expect(screen.getByRole("alert")).toBeInTheDocument();
      expect(screen.getByTestId("policy-save-button")).toBeDisabled();
    }
    expect(expectDefined(captured["admin.savePolicy"]).mutationFn).not.toHaveBeenCalled();
    await user.type(amount, "4");
    expect(amount).toHaveValue(4);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByTestId("policy-save-button")).toBeEnabled();
    await user.click(screen.getByTestId("policy-save-button"));
    await waitFor(() => {
      expect(expectDefined(captured["admin.savePolicy"]).mutationFn).toHaveBeenCalledTimes(1);
    });
  });
});
