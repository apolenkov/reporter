import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";

import { TRPCProxyContext } from "../../../../shared/lib/trpc/trpc-context";
import { expectDefined } from "../../../../test-utils/expect-defined.js";
import { createMockTRPC } from "../../../../test-utils/mock-trpc";
import type { AdminGroupView, AdminUserView } from "../../model/admin-types/admin-types";
import { useUsersTabState } from "./use-users-tab-state";
import { UsersTab } from "./users-tab";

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

// Mutation behavior is asserted through callbacks and UI state; toast output is
// stubbed so those assertions stay focused on the Users flow.
vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

function buildProxy() {
  return createMockTRPC([
    { path: ["admin", "saveUser"], mutation: true },
    { path: ["admin", "deleteUser"], mutation: true },
    { path: ["admin", "deactivateUser"], mutation: true },
    { path: ["admin", "activateUser"], mutation: true },
    { path: ["admin", "snapshot"] },
    { path: ["admin", "getSettings"] },
    { path: ["admin", "getOrganization"] },
    { path: ["org", "getPublic"] },
    { path: ["auth", "me"] },
    { path: ["weeklyReport", "get"] },
  ]);
}

const GROUP: AdminGroupView = {
  id: "g1",
  name: "Alpha",
  description: null,
  archived: false,
  headUserId: null,
};

const USER: AdminUserView = {
  id: "u1",
  name: "Ivanova Alice",
  lastName: "Ivanova",
  firstName: "Alice",
  middleName: null,
  position: "Team Lead",
  email: "alice@example.com",
  role: "lead",
  groupId: "g1",
  department: "Alpha",
  isActive: true,
};

function renderTab(users: AdminUserView[] = [USER], groups: AdminGroupView[] = [GROUP]) {
  const { proxy, captured } = buildProxy();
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

  render(<UsersTab users={users} groups={groups} />, { wrapper: Wrapper });
  return { qc, captured, proxy };
}

function renderState(users: AdminUserView[] = [USER], groups: AdminGroupView[] = [GROUP]) {
  const { proxy, captured } = buildProxy();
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

  const rendered = renderHook(() => useUsersTabState(users, groups), {
    wrapper: Wrapper,
  });
  return { ...rendered, captured };
}

function openDialog() {
  const header = within(screen.getByTestId("users-tab-header"));
  fireEvent.click(header.getByRole("button", { name: /add user/i }));
}

describe("UsersTab — dialog keyboard and click behavior", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("pressing Escape removes the dialog from the DOM", () => {
    renderTab();

    openDialog();
    expect(screen.getByTestId("crud-sheet")).toBeInTheDocument();

    fireEvent.keyDown(document, { key: "Escape" });

    expect(screen.queryByTestId("crud-sheet")).not.toBeInTheDocument();
  });

  it("clicking Cancel removes the dialog from the DOM", () => {
    renderTab();

    openDialog();
    expect(screen.getByTestId("crud-sheet")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /^cancel$/i }));

    expect(screen.queryByTestId("crud-sheet")).not.toBeInTheDocument();
  });

  it("clicking the backdrop div (data-testid=crud-sheet) removes the dialog from the DOM", async () => {
    renderTab();

    openDialog();
    expect(screen.getByTestId("crud-sheet")).toBeInTheDocument();

    await userEvent.click(screen.getByTestId("crud-sheet"));

    expect(screen.queryByTestId("crud-sheet")).not.toBeInTheDocument();
  });

  it("clicking inside the dialog panel (role=dialog) does NOT remove the dialog", () => {
    renderTab();

    openDialog();
    expect(screen.getByTestId("crud-sheet")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("dialog"));

    expect(screen.getByTestId("crud-sheet")).toBeInTheDocument();
  });

  it("keeps the dialog open on Escape and backdrop click while Save is pending", async () => {
    const { captured } = renderTab([], [GROUP]);
    expectDefined(captured["admin.saveUser"]).mutationFn.mockReturnValue(
      new Promise<never>(() => undefined),
    );
    const user = userEvent.setup();

    openDialog();
    await user.type(screen.getByLabelText(/^last name$/i), "Petrov");
    await user.type(screen.getByLabelText(/^first name$/i), "Ivan");
    await user.type(screen.getByLabelText(/^email$/i), "ivan@example.com");
    await user.click(screen.getByRole("button", { name: "Add user" }));

    await screen.findByRole("button", { name: "Saving…" });
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    await user.click(screen.getByTestId("crud-sheet"));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("locks the submitted draft while pending and unlocks it unchanged after failure", async () => {
    const deferred = Promise.withResolvers<unknown>();
    const { captured } = renderTab([], [GROUP]);
    const saveUser = expectDefined(captured["admin.saveUser"]);
    saveUser.mutationFn.mockReturnValue(deferred.promise);
    const user = userEvent.setup();

    openDialog();
    const lastName = screen.getByLabelText(/^last name$/i);
    await user.type(lastName, "Petrov");
    await user.type(screen.getByLabelText(/^first name$/i), "Ivan");
    await user.type(screen.getByLabelText(/^email$/i), "ivan@example.com");
    await user.click(screen.getByRole("button", { name: "Add user" }));

    await screen.findByRole("button", { name: "Saving…" });
    expect(lastName).toBeDisabled();
    await user.click(lastName);
    await user.keyboard("Unsent replacement");
    expect(lastName).toHaveValue("Petrov");
    expect(saveUser.calls[0]).toMatchObject({ lastName: "Petrov" });

    act(() => {
      deferred.reject(new Error("save failed"));
    });
    await waitFor(() => {
      expect(lastName).toBeEnabled();
    });
    expect(lastName).toHaveValue("Petrov");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Could not save. Try again.");
  });

  it("shows a known duplicate-email refusal at the email field and keeps the footer as fallback", async () => {
    document.cookie = "NEXT_LOCALE=en";
    onTestFinished(() => {
      document.cookie = "NEXT_LOCALE=; max-age=0";
    });
    const { captured } = renderTab([], [GROUP]);
    expectDefined(captured["admin.saveUser"]).mutationFn.mockRejectedValueOnce(
      new Error("A user with this email or SAML identity already exists."),
    );
    const user = userEvent.setup();

    openDialog();
    await user.type(screen.getByLabelText(/^last name$/i), "Petrov");
    await user.type(screen.getByLabelText(/^first name$/i), "Ivan");
    const email = screen.getByLabelText<HTMLInputElement>(/^email$/i);
    await user.type(email, "ivan@example.com");
    await user.click(screen.getByRole("button", { name: "Add user" }));

    await waitFor(() => {
      expect(email).toHaveAttribute("aria-invalid", "true");
    });
    expect(email).toHaveAttribute("aria-describedby", "user-email-error");
    const shown = "A user with this email or sign-in identity already exists.";
    expect(email).toHaveAccessibleDescription(shown);
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    expect(screen.getByRole("alert")).toHaveTextContent(shown);
    expect(screen.getAllByText(shown)).toHaveLength(1);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("names every missing field on Save and focuses the first one", async () => {
    const { captured } = renderTab([], [GROUP]);
    openDialog();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Add user" }));

    expect(screen.getByLabelText(/^last name$/i)).toHaveFocus();
    expect(screen.getByLabelText(/^last name$/i)).toHaveAccessibleDescription(
      "Fill in this field.",
    );
    expect(screen.getByLabelText(/^email$/i)).toHaveAccessibleDescription("Email is required.");
    expect(screen.getByLabelText(/^middle name$/i)).not.toHaveAttribute("aria-invalid");
    expect(expectDefined(captured["admin.saveUser"]).mutationFn).not.toHaveBeenCalled();
  });

  it("keeps the long user form scrollable inside the viewport", () => {
    renderTab();

    openDialog();

    expect(screen.getByRole("dialog")).toHaveClass("max-h-[calc(100dvh-2rem)]", "overflow-hidden");
    expect(screen.getByLabelText(/^last name$/i).closest('[data-slot="dialog-body"]')).toHaveClass(
      "overflow-y-auto",
    );
  });

  it("submits exactly once from Enter in a valid field", async () => {
    const { captured } = renderTab([], [GROUP]);
    const saveUser = expectDefined(captured["admin.saveUser"]);
    saveUser.mutationFn.mockResolvedValue(undefined);
    const user = userEvent.setup();

    openDialog();
    await user.type(screen.getByLabelText(/^last name$/i), "Petrov");
    await user.type(screen.getByLabelText(/^first name$/i), "Ivan");
    await user.type(screen.getByLabelText(/^email$/i), "ivan@example.com");
    await user.keyboard("{Enter}");

    await waitFor(() => {
      expect(saveUser.mutationFn).toHaveBeenCalledOnce();
    });
  });

  it("validates email on blur and exposes the error to assistive technology", async () => {
    renderTab();
    const user = userEvent.setup();

    openDialog();
    const email = screen.getByLabelText<HTMLInputElement>(/^email$/i);
    await user.type(email, "not-an-email");
    await user.tab();

    expect(email).toHaveAttribute("name", "email");
    expect(email).toHaveAttribute("autocomplete", "email");
    expect(email).toHaveAttribute("aria-invalid", "true");
    expect(email).toHaveAttribute("aria-describedby", "user-email-error");
    expect(screen.getByRole("alert")).toHaveTextContent("Enter a valid email address.");
  });
});

describe("UsersTab — owning group validation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it.each(["", " \t "])("disables save for a non-viewer with an empty group (%s)", (groupId) => {
    const { result } = renderState([], []);

    act(() => {
      result.current.openAdd();
      result.current.setForm({
        ...result.current.form,
        lastName: "Petrov",
        firstName: "Ivan",
        email: "ivan@example.com",
        groupId,
      });
    });

    expect(result.current.canSave).toBe(false);
  });

  it("shows the missing-group error when the save path receives whitespace", () => {
    const { result, captured } = renderState([], []);

    act(() => {
      result.current.openAdd();
      result.current.setForm({
        ...result.current.form,
        lastName: "Petrov",
        firstName: "Ivan",
        email: "ivan@example.com",
        groupId: " \t ",
      });
    });

    expect(() => {
      act(() => {
        result.current.handleSave();
      });
    }).not.toThrow();
    expect(toast.error).toHaveBeenCalledWith("A non-viewer user requires an owning group");
    const saveUser = expectDefined(captured["admin.saveUser"]);
    expect(saveUser.mutationFn).not.toHaveBeenCalled();
  });

  it("keeps a groupless viewer saveable", () => {
    const { result } = renderState([], []);

    act(() => {
      result.current.openAdd();
      result.current.setForm({
        ...result.current.form,
        lastName: "Viewer",
        firstName: "Vera",
        email: "vera@example.com",
        role: "viewer",
        groupId: null,
      });
    });

    expect(result.current.canSave).toBe(true);
  });
});

describe("UsersTab — invalidation contract", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("Save user invalidates admin.getOrganization by its specific queryKey", async () => {
    const { qc, captured, proxy } = renderTab([], [GROUP]);
    expectDefined(captured["admin.saveUser"]).mutationFn.mockResolvedValue(undefined);
    const invalidateSpy = vi.spyOn(qc, "invalidateQueries");

    openDialog();

    const user = userEvent.setup();
    await user.type(screen.getByLabelText(/^last name$/i), "Petrov");
    await user.type(screen.getByLabelText(/^first name$/i), "Ivan");
    await user.type(screen.getByLabelText(/email/i), "new@example.com");

    await user.click(screen.getByRole("button", { name: /^add user$/i }));

    const organizationFilter = proxy.admin.getOrganization.pathFilter();
    await waitFor(() => {
      expect(invalidateSpy).toHaveBeenCalledWith(organizationFilter);
    });
  });
});

it("resets empty user filters", () => {
  renderTab();
  const status = screen.getByTestId("users-status-filter");
  const role = screen.getByTestId("users-role-filter");
  const group = screen.getByTestId("users-group-filter");
  fireEvent.change(group, { target: { value: GROUP.id } });
  fireEvent.change(role, { target: { value: "head" } });
  fireEvent.change(status, { target: { value: "inactive" } });
  expect(group).toHaveValue(GROUP.id);
  expect(role).toHaveValue("head");
  expect(status).toHaveValue("inactive");
  expect(screen.getByTestId("users-table")).not.toHaveTextContent(USER.email);
  fireEvent.change(screen.getByRole("searchbox", { name: "Search users" }), {
    target: { value: "missing" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Reset filters" }));
  expect(screen.getByRole("searchbox", { name: "Search users" })).toHaveValue("");
  expect(group).toHaveValue("all");
  expect(role).toHaveValue("all");
  expect(status).toHaveValue("all");
  expect(screen.getByTestId("users-table")).toHaveTextContent(USER.email);
});

it("keeps the initial action for an empty user directory", () => {
  renderTab([]);
  expect(screen.queryByRole("button", { name: "Reset filters" })).toBeNull();
});

it("shows an email match before saving", () => {
  renderTab();
  openDialog();
  const field = screen.getByLabelText(/^email$/i);
  fireEvent.change(field, { target: { value: USER.email.toUpperCase() } });
  expect(screen.getByText("This email is already in use.")).toBeVisible();
  expect(field).toHaveAttribute("aria-invalid", "true");
  const save = within(screen.getByRole("dialog")).getByRole("button", { name: "Add user" });
  expect(save).toBeDisabled();
  expect(within(save).getByText("Add")).toHaveClass("sm:hidden");
  fireEvent.change(field, { target: { value: "other@example.com" } });
  expect(screen.queryByText("This email is already in use.")).toBeNull();
  expect(save).toBeEnabled();
});

it("allows unchanged email and compares against inactive users", () => {
  const { result } = renderState([
    USER,
    { ...USER, id: "inactive", isActive: false, email: "other@example.com" },
  ]);
  act(() => {
    result.current.openEdit(USER);
  });
  expect(result.current.duplicateEmail).toBe(false);
  act(() => {
    result.current.setForm({ ...result.current.form, email: " OTHER@example.com " });
  });
  expect(result.current.duplicateEmail).toBe(true);
});
