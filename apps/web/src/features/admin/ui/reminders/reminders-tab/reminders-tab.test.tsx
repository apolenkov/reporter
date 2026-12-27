import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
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

const expectDisabled = (el: HTMLElement, busy: boolean) => {
  expect(el.matches(":disabled")).toBe(busy);
};

const expectAriaBusy = (control: HTMLElement, busy: boolean) => {
  expect(control.getAttribute("aria-disabled")).toBe(busy ? "true" : null);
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

const executionBase: AdminReminderExecutionView = {
  id: "c0000000-0000-4000-8000-000000000001",
  ruleId: "c0000000-0000-4000-8000-000000000002",
  reportId: "c0000000-0000-4000-8000-000000000003",
  status: "failed",
  scheduledFor: new Date("2026-05-07T10:00:00.000Z"),
  sentAt: null,
  recipientEmail: "lead@example.com",
  errorMessage: "SMTP unavailable",
};

describe("RemindersTab — empty-state bell SVG a11y", () => {
  it("bell SVG in empty state has aria-hidden='true'", () => {
    renderTab({ policies: [], derivedRulesByPolicyId: {} });
    fireEvent.click(screen.getByRole("button", { name: /^cancel$/i }));
    const emptyState = screen.getByTestId("reminders-empty-state");
    const svg = emptyState.querySelector("svg");
    expect(svg).not.toBeNull();
    expect(svg).toHaveAttribute("aria-hidden", "true");
  });

  it("bell SVG in empty state is not exposed to assistive technology", () => {
    renderTab({ policies: [], derivedRulesByPolicyId: {} });
    fireEvent.click(screen.getByRole("button", { name: /^cancel$/i }));
    const emptyState = screen.getByTestId("reminders-empty-state");
    const svgsInEmptyState = emptyState.querySelectorAll("svg");
    svgsInEmptyState.forEach((svg) => {
      expect(svg).toHaveAttribute("aria-hidden", "true");
    });
    const emptyStateScope = within(emptyState);
    expect(emptyStateScope.queryAllByRole("img")).toHaveLength(0);
    expect(emptyStateScope.queryAllByRole("graphics-symbol")).toHaveLength(0);
  });
});

describe("RemindersTab — delivery activity", () => {
  it("renders durable queued, sending, sent and failed outcomes", () => {
    renderTab({
      executions: [
        { ...executionBase, status: "queued", errorMessage: null },
        {
          ...executionBase,
          id: "c0000000-0000-4000-8000-000000000004",
          status: "sending",
          errorMessage: null,
        },
        {
          ...executionBase,
          id: "c0000000-0000-4000-8000-000000000005",
          status: "sent",
          sentAt: new Date("2026-05-07T10:01:00.000Z"),
          errorMessage: null,
        },
        { ...executionBase, id: "c0000000-0000-4000-8000-000000000006" },
      ],
    });

    const activity = screen.getByRole("region", {
      name: "Delivery activity",
    });
    expect(activity).toHaveTextContent("4 executions");
    expect(activity).toHaveTextContent("Queued");
    expect(activity).toHaveTextContent("Sending");
    expect(activity).toHaveTextContent("Sent");
    expect(activity).toHaveTextContent("Failed");
    expect(activity).toHaveTextContent("Sending failed");
  });

  it("styles the table like the other admin tables: plain-case semibold headers, regular e-mail", () => {
    renderTab({ executions: [{ ...executionBase }] });

    const header = screen.getByRole("columnheader", { name: "Recipient" });
    expect(header).toHaveClass("font-semibold");
    expect(header.closest("thead")?.className).not.toContain("uppercase");
    const email = screen.getByRole("cell", {
      name: executionBase.recipientEmail,
    });
    expect(email).not.toHaveClass("font-medium");
  });
});

describe("RemindersTab — plain-language cards", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("shows on and off by fill and thumb position within a 44px target", () => {
    renderTab();

    const on = screen.getByTestId(`toggle-${policyDeadline.id}`);
    const off = screen.getByTestId(`toggle-${policyEscalation.id}`);
    expect(on).toBeChecked();
    expect(on).toHaveClass("h-5", "before:-inset-y-3.5", "data-[state=checked]:bg-brand-accent");
    expect(on.firstElementChild).toHaveClass("data-[state=checked]:translate-x-4");
    expect(on.firstElementChild).toHaveAttribute("data-state", "checked");
    expect(off).not.toBeChecked();
    expect(off).toHaveClass("bg-card", "border-input");
    expect(off.firstElementChild).toHaveAttribute("data-state", "unchecked");
  });

  it("renders each reminder as plain timing + recipient + next-send, no jargon", () => {
    renderTab();

    const row = screen.getByTestId(`policy-row-${policyDeadline.id}`);
    expect(row).toHaveTextContent("24 hours before deadline");
    expect(row).toHaveTextContent("Notifies reporters who still owe a report");
    expect(row).toHaveTextContent(/Next send: Thu, May 7, 1:00\sPM MSK, then every period/u);
    expect(row).not.toHaveTextContent("T-24h");
    expect(row).not.toHaveTextContent("lead-with-draft");

    const row2 = screen.getByTestId(`policy-row-${policyEscalation.id}`);
    expect(row2).toHaveTextContent("2 hours after deadline");
    expect(row2).toHaveTextContent("Sends the department head a digest of late reporters");
    // Inactive policy → no upcoming send.
    expect(row2).toHaveTextContent("No upcoming sends");
    expect(row2).not.toHaveTextContent("escalation");
    expect(row2).not.toHaveTextContent("head-of-late");
  });

  it("does not invent a send date for an enabled reminder without generated rules", () => {
    renderTab({ policies: [policyDeadline], derivedRulesByPolicyId: {} });
    const row = screen.getByTestId(`policy-row-${policyDeadline.id}`);
    expect(row).toHaveTextContent("Next send date not available yet");
    expect(row).not.toHaveTextContent("Next send:");
  });

  it("shows 'No upcoming sends' for an active policy whose rules already fired", () => {
    renderTab({
      policies: [policyDeadline],
      derivedRulesByPolicyId: {
        [policyDeadline.id]: [{ ...futureRule, fireAt: new Date("2000-01-01T00:00:00.000Z") }],
      },
    });
    const row = screen.getByTestId(`policy-row-${policyDeadline.id}`);
    expect(row).toHaveTextContent("No upcoming sends");
    expect(row).not.toHaveTextContent("Next send:");
  });

  it("drops an elapsed next send when the admin searches without remounting", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(new Date("2099-05-07T09:59:00.000Z"));
      renderTab();
      const row = screen.getByTestId(`policy-row-${policyDeadline.id}`);
      expect(row).toHaveTextContent("Next send: Thu, May 7,");

      vi.setSystemTime(new Date("2099-05-07T10:01:00.000Z"));
      fireEvent.change(screen.getByLabelText(/Search reminders/i), {
        target: { value: "deadline" },
      });

      expect(screen.getByTestId(`policy-row-${policyDeadline.id}`)).toBe(row);
      expect(row).toHaveTextContent("No upcoming sends");
      expect(row).not.toHaveTextContent("Next send:");
    } finally {
      vi.useRealTimers();
    }
  });

  it.each(
    ["toggle", "remove"].flatMap((operation) =>
      [
        { settledIndex: 0, outcome: "success" },
        { settledIndex: 1, outcome: "success" },
        { settledIndex: 0, outcome: "error" },
        { settledIndex: 1, outcome: "error" },
      ].map((scenario) => ({ ...scenario, operation })),
    ),
  )(
    "keeps overlapping $operation requests independent when request $settledIndex settles with $outcome",
    async ({ settledIndex, outcome, operation }) => {
      const requests = [Promise.withResolvers<unknown>(), Promise.withResolvers<unknown>()];
      const untouchedPolicy = {
        ...policyDeadline,
        id: "b0000000-0000-4000-8000-000000000003",
      };
      const { captured } = renderTab({
        policies: [policyDeadline, policyEscalation, untouchedPolicy],
      });
      const mutation = expectDefined(
        captured[operation === "toggle" ? "admin.savePolicy" : "admin.removePolicy"],
      ).mutationFn;
      mutation
        .mockImplementationOnce(() => expectDefined(requests[0]).promise)
        .mockImplementationOnce(() => expectDefined(requests[1]).promise);
      const policies = [policyDeadline, policyEscalation];
      const pendingIndex = settledIndex === 0 ? 1 : 0;
      const startRequest = (policy: AdminReminderPolicyView) => {
        if (operation === "remove") {
          fireEvent.pointerDown(screen.getByTestId(`policy-menu-${policy.id}`), {
            button: 0,
            pointerType: "mouse",
          });
        }
        fireEvent.click(screen.getByTestId(`${operation}-${policy.id}`));
        if (operation === "remove") {
          fireEvent.click(
            within(screen.getByRole("alertdialog")).getByRole("button", {
              name: "Delete",
            }),
          );
        }
      };
      const assertRowBusy = (policy: AdminReminderPolicyView, busy: boolean) => {
        expectDisabled(screen.getByTestId(`toggle-${policy.id}`), busy);
        expectAriaBusy(screen.getByTestId(`edit-${policy.id}`), busy);
        fireEvent.pointerDown(screen.getByTestId(`policy-menu-${policy.id}`), {
          button: 0,
          pointerType: "mouse",
        });
        expectAriaBusy(screen.getByTestId(`remove-${policy.id}`), busy);
        fireEvent.keyDown(document, { key: "Escape" });
      };

      try {
        startRequest(policyDeadline);
        await waitFor(() => {
          expect(mutation).toHaveBeenCalledTimes(1);
        });
        startRequest(policyEscalation);
        await waitFor(() => {
          expect(mutation).toHaveBeenCalledTimes(2);
        });

        assertRowBusy(policyDeadline, true);
        assertRowBusy(policyEscalation, true);
        assertRowBusy(untouchedPolicy, false);

        await act(async () => {
          const request = expectDefined(requests[settledIndex]);
          if (outcome === "error") request.reject(new Error("Save failed"));
          else request.resolve(undefined);
          await Promise.allSettled([request.promise]);
        });
        await waitFor(
          () => {
            assertRowBusy(expectDefined(policies[settledIndex]), false);
          },
          { timeout: 1000 },
        );
        assertRowBusy(expectDefined(policies[pendingIndex]), true);
        assertRowBusy(untouchedPolicy, false);

        await act(async () => {
          expectDefined(requests[pendingIndex]).resolve(undefined);
          await expectDefined(requests[pendingIndex]).promise;
        });
        await waitFor(
          () => {
            assertRowBusy(policyDeadline, false);
            assertRowBusy(policyEscalation, false);
          },
          { timeout: 1000 },
        );
      } finally {
        await act(async () => {
          for (const request of requests) request.resolve(undefined);
          await Promise.allSettled(requests.map((request) => request.promise));
        });
      }
    },
  );

  it("toggles a reminder on/off via the existing save mutation", async () => {
    const user = userEvent.setup();
    const { captured } = renderTab();

    await user.click(screen.getByTestId(`toggle-${policyDeadline.id}`));

    const savePolicyEntry = expectDefined(captured["admin.savePolicy"]);
    await waitFor(() => {
      expect(savePolicyEntry.mutationFn).toHaveBeenCalledTimes(1);
    });
    expect(savePolicyEntry.mutationFn.mock.calls[0]?.[0]).toEqual({
      ...policyDeadline,
      active: false,
    });
    await waitFor(() => {
      expect(toastSuccess).toHaveBeenCalledWith("Reminder updated");
    });
  });

  it("toggles an INACTIVE reminder back on (proves the flip, not a constant)", async () => {
    const user = userEvent.setup();
    const { captured } = renderTab();

    // policyEscalation is active:false → toggling must write active=true.
    await user.click(screen.getByTestId(`toggle-${policyEscalation.id}`));

    const savePolicyEntry = expectDefined(captured["admin.savePolicy"]);
    await waitFor(() => {
      expect(savePolicyEntry.mutationFn).toHaveBeenCalledTimes(1);
    });
    expect(savePolicyEntry.mutationFn.mock.calls[0]?.[0]).toEqual({
      ...policyEscalation,
      active: true,
    });
  });

  it("gates next-send on the active flag even when a future rule exists", () => {
    // Inactive policy WITH an upcoming rule must still read "No upcoming sends".
    renderTab({
      policies: [policyEscalation],
      derivedRulesByPolicyId: {
        [policyEscalation.id]: [{ ...futureRule, policyId: policyEscalation.id }],
      },
    });
    const row = screen.getByTestId(`policy-row-${policyEscalation.id}`);
    expect(row).toHaveTextContent("No upcoming sends");
    expect(row).not.toHaveTextContent("Next send:");
  });

  it("picks the earliest future rule for the next-send line", () => {
    renderTab({
      policies: [policyDeadline],
      derivedRulesByPolicyId: {
        [policyDeadline.id]: [
          {
            ...futureRule,
            fireAt: new Date("2099-05-07T10:00:00.000Z"),
          },
          {
            ...futureRule,
            fireAt: new Date("2098-03-02T10:00:00.000Z"),
          },
        ],
      },
    });
    const row = screen.getByTestId(`policy-row-${policyDeadline.id}`);
    expect(row).toHaveTextContent(/Next send: Sun, Mar 2, 1:00\sPM MSK, then every period/u);
    expect(row).not.toHaveTextContent("May 7");
  });
});

describe("RemindersTab — add / edit form", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("shows only the open form when there are no reminders", async () => {
    const user = userEvent.setup();
    renderTab({ policies: [], derivedRulesByPolicyId: {} });

    expect(screen.getByTestId("policy-form")).toBeInTheDocument();
    expect(screen.getByTestId("new-policy-button")).toBeDisabled();
    expect(screen.queryByTestId("reminders-empty-state")).toBeNull();

    await user.click(screen.getByRole("button", { name: /^cancel$/i }));

    expect(screen.queryByTestId("policy-form")).toBeNull();
    expect(screen.getByTestId("reminders-empty-state")).toHaveTextContent(/No reminders yet/i);
    const emptyState = within(screen.getByTestId("reminders-empty-state"));
    expect(emptyState.getByRole("button", { name: "Add reminder" })).toBeInTheDocument();
  });

  it("opens the form on 'Add reminder' and submits the deadline→leads preset", async () => {
    const user = userEvent.setup();
    const { captured } = renderTab();

    const newReminderButton = screen.getByTestId("new-policy-button");
    expect(newReminderButton).not.toBeDisabled();
    await user.click(newReminderButton);
    expect(screen.getByTestId("policy-form")).toBeInTheDocument();

    await user.click(screen.getByTestId("policy-save-button"));

    const savePolicyEntry = expectDefined(captured["admin.savePolicy"]);
    await waitFor(() => {
      expect(savePolicyEntry.mutationFn).toHaveBeenCalledTimes(1);
    });
    const arg = savePolicyEntry.mutationFn.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(arg.kind).toBe("deadline");
    expect(arg.audience).toBe("lead-with-draft");
    expect(arg.offsetMinutes).toBe(-1440);
    expect(arg.timezone).toBe("Europe/Moscow");
    expect(arg.active).toBe(true);
    expect(arg.validUntil).toBeNull();
    expect(arg.validFrom).toBeInstanceOf(Date);
    expect(typeof arg.id).toBe("string");
    await waitFor(() => {
      expect(toastSuccess).toHaveBeenCalledWith("Reminder created");
    });
  });
});

describe("RemindersTab — remove dialog focus", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it.each(["cancel", "escape"] as const)(
    "returns focus to the row menu button after %s",
    async (how) => {
      renderTab();
      const user = userEvent.setup();
      const trigger = screen.getByTestId(`policy-menu-${policyDeadline.id}`);
      await user.click(trigger);
      await user.click(screen.getByTestId(`remove-${policyDeadline.id}`));

      const dialog = await screen.findByRole("alertdialog");
      if (how === "cancel") {
        await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
      } else {
        fireEvent.keyDown(document, { key: "Escape" });
      }
      await waitFor(() => {
        expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
      });
      await waitFor(() => {
        expect(trigger).toHaveFocus();
      });
    },
  );
});
