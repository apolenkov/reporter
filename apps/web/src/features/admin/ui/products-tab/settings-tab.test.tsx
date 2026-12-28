import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AppSettings } from "@weeklyreport/shared";
import { MAX_FULL_NAME_LENGTH } from "@weeklyreport/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { expectDefined } from "../../../../test-utils/expect-defined";
import { createMockTRPC } from "../../../../test-utils/mock-trpc";

const toastSuccess = vi.fn<(...args: unknown[]) => void>();
const toastError = vi.fn<(...args: unknown[]) => void>();
vi.mock("sonner", () => ({
  toast: {
    success: (...args: unknown[]) => {
      toastSuccess(...args);
    },
    error: (...args: unknown[]) => {
      toastError(...args);
    },
    info: vi.fn(),
  },
}));
const navigation = vi.hoisted(() => ({
  search: "tab=settings",
  replace: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  usePathname: () => "/admin",
  useRouter: () => ({ replace: navigation.replace }),
  useSearchParams: () => new URLSearchParams(navigation.search),
}));
import { buildProxy, ORG_DATA, renderSettings } from "./settings-tab.fixtures";

beforeEach(() => {
  navigation.search = "tab=settings";
  navigation.replace.mockReset();
});

describe("SettingsTab — Identity sub-tab", () => {
  beforeEach(() => {
    toastSuccess.mockReset();
    toastError.mockReset();
  });

  it("describes the four panels including the timezone rather than reminders", async () => {
    renderSettings(buildProxy().proxy);
    expect(
      await screen.findByText(
        "Organization identity, reporting defaults, timezone, and notifications.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("tabpanel")).toHaveClass("pt-4");
  });

  it("ignores repeated settings sections instead of selecting the first", async () => {
    navigation.search = "tab=settings&settingsTab=periods&settingsTab=identity&tag=a&tag=b";
    renderSettings(buildProxy().proxy);
    expect(await screen.findByRole("tab", { name: "Identity" })).toHaveAttribute(
      "aria-selected",
      "true",
    );

    await userEvent.setup().click(screen.getByRole("tab", { name: "Period rules" }));
    expect(screen.getByRole("tab", { name: "Period rules" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(navigation.replace).toHaveBeenCalledWith(
      "/admin?tab=settings&settingsTab=periods&tag=a&tag=b",
      { scroll: false },
    );
  });

  it("expires an optimistic section after URL commit before same-tab re-entry", async () => {
    const { rerender } = renderSettings(buildProxy().proxy);
    const user = userEvent.setup();

    await user.click(screen.getByRole("tab", { name: "Period rules" }));
    expect(screen.getByRole("tab", { name: "Period rules" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(navigation.replace).toHaveBeenCalledWith("/admin?tab=settings&settingsTab=periods", {
      scroll: false,
    });

    navigation.search = "tab=settings&settingsTab=periods";
    rerender();
    expect(screen.getByRole("tab", { name: "Period rules" })).toHaveAttribute(
      "aria-selected",
      "true",
    );

    navigation.search = "tab=settings";
    rerender();
    expect(screen.getByRole("tab", { name: "Identity" })).toHaveAttribute("aria-selected", "true");
  });

  it("loads the organization row into the Identity form", async () => {
    const { proxy } = buildProxy();
    renderSettings(proxy);

    // Wait for the org query to populate the form.
    const shortNameInput = await screen.findByLabelText<HTMLInputElement>(/short name/i);
    await waitFor(() => {
      expect(shortNameInput.value).toBe("Demo");
    });

    const fullNameInput = screen.getByLabelText<HTMLInputElement>(/full name/i);
    expect(fullNameInput.value).toBe("Example Software Department");
    expect(fullNameInput.maxLength).toBe(MAX_FULL_NAME_LENGTH);
    expect(screen.getByText(`${ORG_DATA.fullName.length}/${MAX_FULL_NAME_LENGTH}`)).toBeTruthy();
    expect(screen.getByText(new RegExp(`max ${MAX_FULL_NAME_LENGTH} chars`, "i"))).toBeTruthy();

    // Save is unavailable without changes and says why; editing enables it.
    const saveButton = screen.getByRole<HTMLButtonElement>("button", {
      name: /save identity/i,
    });
    await waitFor(() => {
      expect(saveButton.disabled).toBe(true);
    });
    expect(saveButton).toHaveAccessibleDescription("No changes to save.");
    fireEvent.change(shortNameInput, { target: { value: "Demo 2" } });
    await waitFor(() => {
      expect(saveButton.disabled).toBe(false);
    });
  });

  it("keeps the Identity form busy until the organization query hydrates it", async () => {
    let resolveOrganization!: (organization: typeof ORG_DATA) => void;
    const organizationQuery = new Promise<typeof ORG_DATA>((resolve) => {
      resolveOrganization = resolve;
    });
    const proxy = createMockTRPC([
      {
        path: ["admin", "getOrganization"],
        query: () => organizationQuery,
      },
      { path: ["admin", "updateOrganization"], mutation: true },
      { path: ["admin", "updateSettings"], mutation: true },
      { path: ["admin", "snapshot"] },
      { path: ["admin", "getSettings"] },
      { path: ["auth", "me"] },
      { path: ["org", "getPublic"] },
      { path: ["weeklyReport", "get"] },
    ]);
    renderSettings(proxy.proxy);

    expect(screen.getByRole("status", { name: "Loading organization identity" })).toHaveAttribute(
      "aria-busy",
      "true",
    );
    expect(screen.queryByLabelText(/short name/i)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /save identity/i })).not.toBeInTheDocument();

    resolveOrganization(ORG_DATA);

    const shortNameInput = await screen.findByLabelText<HTMLInputElement>(/short name/i);
    expect(shortNameInput.value).toBe(ORG_DATA.shortName);
    expect(screen.getByLabelText<HTMLInputElement>(/full name/i).value).toBe(ORG_DATA.fullName);
    expect(
      screen.queryByRole("status", { name: "Loading organization identity" }),
    ).not.toBeInTheDocument();
    const saveButton = screen.getByRole<HTMLButtonElement>("button", {
      name: /save identity/i,
    });
    expect(saveButton).toBeDisabled();
    expect(saveButton).toHaveAccessibleDescription("No changes to save.");
  });

  it("surfaces an organization-query failure instead of a disabled blank form", async () => {
    const proxy = createMockTRPC([
      {
        path: ["admin", "getOrganization"],
        query: () => {
          throw new Error("boom");
        },
      },
      { path: ["admin", "updateOrganization"], mutation: true },
      { path: ["admin", "updateSettings"], mutation: true },
      { path: ["admin", "snapshot"] },
      { path: ["admin", "getSettings"] },
      { path: ["auth", "me"] },
      { path: ["org", "getPublic"] },
      { path: ["weeklyReport", "get"] },
    ]);
    renderSettings(proxy.proxy);

    expect(await screen.findByTestId("org-identity-load-error")).toBeInTheDocument();
    expect(screen.queryByLabelText(/short name/i)).not.toBeInTheDocument();
  });

  it("edits the Identity form and submits via the mutation hook", async () => {
    const { proxy, captured } = buildProxy();
    renderSettings(proxy);

    const shortNameInput = await screen.findByLabelText<HTMLInputElement>(/short name/i);
    await waitFor(() => {
      expect(shortNameInput.value).toBe("Demo");
    });

    const fullNameInput = screen.getByLabelText<HTMLInputElement>(/full name/i);

    fireEvent.change(shortNameInput, { target: { value: "PLAT" } });
    fireEvent.change(fullNameInput, {
      target: { value: "Platform Engineering" },
    });

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /save identity/i }));

    const updateOrgFn = expectDefined(captured["admin.updateOrganization"]).mutationFn;
    await waitFor(() => {
      expect(updateOrgFn).toHaveBeenCalled();
    });
    expect(updateOrgFn.mock.calls[0]?.[0]).toEqual({
      shortName: "PLAT",
      fullName: "Platform Engineering",
    });
  });

  it("shows a newer server identity that arrives while Save is pending", async () => {
    let organization = ORG_DATA;
    let resolveUpdate!: () => void;
    const updatePending = new Promise<void>((resolve) => {
      resolveUpdate = resolve;
    });
    const { proxy, captured } = createMockTRPC([
      {
        path: ["admin", "getOrganization"],
        query: () => organization,
      },
      { path: ["admin", "updateOrganization"], mutation: true },
      { path: ["admin", "updateSettings"], mutation: true },
      { path: ["admin", "snapshot"] },
      { path: ["admin", "getSettings"] },
      { path: ["auth", "me"] },
      { path: ["org", "getPublic"] },
      { path: ["weeklyReport", "get"] },
    ]);
    expectDefined(captured["admin.updateOrganization"]).mutationFn.mockImplementation(
      () => updatePending,
    );
    const originalFetch = globalThis.fetch;
    globalThis.fetch = vi.fn().mockResolvedValue(new Response(null, { status: 200 }));

    try {
      const { qc } = renderSettings(proxy);
      const shortNameInput = await screen.findByLabelText<HTMLInputElement>(/short name/i);
      await waitFor(() => {
        expect(shortNameInput.value).toBe("Demo");
      });
      fireEvent.change(shortNameInput, { target: { value: "SAVED" } });

      const saveButton = screen.getByRole<HTMLButtonElement>("button", {
        name: /save identity/i,
      });
      await userEvent.setup().click(saveButton);
      await waitFor(() => {
        expect(expectDefined(captured["admin.updateOrganization"]).mutationFn).toHaveBeenCalled();
      });
      const pendingOptions = expectDefined(captured["admin.updateOrganization"]).lastOptions;
      const pendingOnSuccess = pendingOptions.onSuccess;

      organization = {
        ...ORG_DATA,
        shortName: "LIVE",
        fullName: "Live server identity",
      };
      qc.setQueryData([["admin", "getOrganization"]], organization);
      await waitFor(() => {
        expect(expectDefined(captured["admin.updateOrganization"]).lastOptions.onSuccess).not.toBe(
          pendingOnSuccess,
        );
        expect(saveButton).toBeDisabled();
        expect(saveButton).toHaveTextContent(/saving/i);
      });
      resolveUpdate();

      await waitFor(() => {
        expect(shortNameInput.value).toBe("LIVE");
      });
      expect(screen.getByLabelText<HTMLInputElement>(/full name/i).value).toBe(
        "Live server identity",
      );
      expect(await screen.findByText(/identity saved/i)).toBeInTheDocument();
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("disables Save when shortName exceeds 16 chars, and re-enables at <=16", async () => {
    const { proxy } = buildProxy();
    renderSettings(proxy);

    const shortNameInput = await screen.findByLabelText<HTMLInputElement>(/short name/i);
    await waitFor(() => {
      expect(shortNameInput.value).toBe("Demo");
    });

    const saveButton = screen.getByRole<HTMLButtonElement>("button", {
      name: /save identity/i,
    });

    // fireEvent.change bypasses the input's maxLength DOM attribute (which
    // only clamps real typed/pasted input), so this is the only way to
    // actually exercise the over-limit disable branch.
    fireEvent.change(shortNameInput, {
      target: { value: "ABCDEFGHIJKLMNOPQ" },
    });

    expect(screen.getByText(/17\/16/)).toBeTruthy();
    await waitFor(() => {
      expect(saveButton.disabled).toBe(true);
    });

    fireEvent.change(shortNameInput, {
      target: { value: "ABCDEFGHIJKLMNOP" },
    });

    expect(screen.getByText(/16\/16/)).toBeTruthy();
    await waitFor(() => {
      expect(saveButton.disabled).toBe(false);
    });
  });

  // Spy on the exact query key because an active query may refetch and clear
  // its invalidated state before the assertion observes it.
  it("Save success invalidates admin.getOrganization by its specific queryKey", async () => {
    const { proxy, captured } = buildProxy();
    // Resolve the mutation so onSuccess fires.
    expectDefined(captured["admin.updateOrganization"]).mutationFn.mockResolvedValue(undefined);
    // Stub fetch so the /api/revalidate-org call in onSuccess does not hang.
    const origFetch = globalThis.fetch;
    globalThis.fetch = vi.fn().mockResolvedValue(new Response(null, { status: 200 }));
    // finally, so a failed assertion cannot leak the stub into later tests.
    try {
      const { qc } = renderSettings(proxy);
      const invalidateSpy = vi.spyOn(qc, "invalidateQueries");

      const shortNameInput = await screen.findByLabelText<HTMLInputElement>(/short name/i);
      await waitFor(() => {
        expect(shortNameInput.value).toBe("Demo");
      });
      fireEvent.change(shortNameInput, { target: { value: "NEWN" } });

      const user = userEvent.setup();
      await user.click(screen.getByRole("button", { name: /save identity/i }));

      // Wait for onSuccess to have fired and invalidateAdmin to have called
      // invalidateQueries with the specific admin.getOrganization key.
      const orgQueryKey = [["admin", "getOrganization"]];
      await waitFor(() => {
        const calledKeys = invalidateSpy.mock.calls.map((c) => JSON.stringify(c[0]));
        expect(calledKeys.some((k) => k.includes(JSON.stringify(orgQueryKey)))).toBe(true);
      });
    } finally {
      globalThis.fetch = origFetch;
    }
  });
});

describe("SettingsTab — Periods sub-tab (new fields)", () => {
  beforeEach(() => {
    toastSuccess.mockReset();
    toastError.mockReset();
  });

  it("renders the new fields and sends them on Save", async () => {
    const { proxy, captured } = buildProxy();
    renderSettings(proxy);

    const user = userEvent.setup();
    await user.click(screen.getByRole("tab", { name: "Period rules" }));

    // periodLengthDays input is present.
    const periodLength = screen.getByLabelText<HTMLInputElement>(/period length/i);
    expect(periodLength.value).toBe("7");
    fireEvent.change(periodLength, { target: { value: "14" } });

    // gracePeriodHours present and editable.
    const grace = screen.getByLabelText<HTMLInputElement>(/grace period/i);
    fireEvent.change(grace, { target: { value: "48" } });

    await user.click(screen.getByRole("button", { name: /save period policy/i }));

    const updateSettingsFn = expectDefined(captured["admin.updateSettings"]).mutationFn;
    await waitFor(() => {
      expect(updateSettingsFn).toHaveBeenCalled();
    });
    const payload = updateSettingsFn.mock.calls[0]?.[0] as Partial<AppSettings>;
    expect(payload.periodLengthDays).toBe(14);
    expect(payload.gracePeriodHours).toBe(48);
    // Other fields preserved on the PATCH payload.
    expect(payload.workingDays).toBe("mon-fri");
    expect(payload.allowLateSubmissions).toBe(true);
  });

  it("leaves autoPublishAfterDeadline enabled regardless of autoCreatePeriods", async () => {
    // The scheduler reads this setting independently, so coupling it to
    // automatic period creation would impose a false dependency.
    const { proxy } = buildProxy();
    renderSettings(proxy);

    const user = userEvent.setup();
    await user.click(screen.getByRole("tab", { name: "Period rules" }));

    const checkbox = screen.getByRole<HTMLInputElement>("checkbox", {
      name: /auto-publish after deadline/i,
    });
    expect(checkbox.disabled).toBe(false);
  });
});
