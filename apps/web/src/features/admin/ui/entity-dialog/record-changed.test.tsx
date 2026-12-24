// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ADMIN_RECORD_CHANGED_MESSAGE, type AdminSnapshot } from "@weeklyreport/shared";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { I18nProvider } from "../../../../i18n/provider";
import { TRPCProxyContext } from "../../../../shared/lib/trpc/trpc-context";
import { expectDefined } from "../../../../test-utils/expect-defined.js";
import { createMockTRPC } from "../../../../test-utils/mock-trpc";
import type {
  AdminGroupView,
  AdminProductView,
  AdminUserView,
} from "../../model/admin-types/admin-types";
import { ActivitiesTab } from "../activities-tab";
import { GroupsTab } from "../groups/groups-tab";
import { ProductsTab } from "../products-tab/products-tab";
import { UsersTab } from "../use-products-tab-state/users-tab";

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

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

const OLD_VERSION = "2026-07-15T10:00:00.000Z";
const NEW_VERSION = "2026-07-15T10:05:00.000Z";

const GROUP: AdminGroupView = {
  id: "g1",
  name: "Альфа",
  description: null,
  archived: false,
  headUserId: null,
  updatedAt: OLD_VERSION,
};

const USER: AdminUserView = {
  id: "u1",
  name: "Иванова Алиса",
  lastName: "Иванова",
  firstName: "Алиса",
  middleName: null,
  position: "Тимлид",
  email: "alice@example.com",
  role: "lead",
  groupId: "g1",
  department: "Альфа",
  isActive: true,
  updatedAt: OLD_VERSION,
};

const freshSnapshot: AdminSnapshot = {
  users: [
    {
      id: USER.id,
      email: USER.email,
      name: "Свежина Алиса",
      lastName: "Свежина",
      firstName: "Алиса",
      middleName: null,
      position: "Тимлид",
      role: "lead",
      reportingGroupId: GROUP.id,
      reportingGroupName: GROUP.name,
      isActive: true,
      updatedAt: new Date(NEW_VERSION),
    },
  ],
  groups: [
    {
      id: GROUP.id,
      name: GROUP.name,
      description: null,
      archived: false,
      headUserId: null,
      updatedAt: new Date(OLD_VERSION),
    },
  ],
  projects: [],
  periods: [],
  reminderRules: [],
  reminderExecutions: [],
  policies: [],
};

function renderUsersTab() {
  const { proxy, captured } = createMockTRPC([
    { path: ["admin", "saveUser"], mutation: true },
    { path: ["admin", "deleteUser"], mutation: true },
    { path: ["admin", "deactivateUser"], mutation: true },
    { path: ["admin", "activateUser"], mutation: true },
    { path: ["admin", "snapshot"], query: freshSnapshot },
  ]);
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  function Wrapper({ children }: { readonly children: ReactNode }) {
    return (
      <I18nProvider initialLocale="ru">
        <QueryClientProvider client={qc}>
          <TRPCProxyContext.Provider value={proxy}>{children}</TRPCProxyContext.Provider>
        </QueryClientProvider>
      </I18nProvider>
    );
  }

  render(<UsersTab users={[USER]} groups={[GROUP]} />, { wrapper: Wrapper });
  return { save: expectDefined(captured["admin.saveUser"]) };
}

async function openUserEditor(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("button", { name: "Изменить: Иванова Алиса" }));
  return screen.getByLabelText(/^Фамилия/);
}

afterEach(() => {
  cleanup();
});

describe("Admin record version conflict", () => {
  it("keeps the draft, asks before reloading, then saves with the fresh version", async () => {
    const user = userEvent.setup();
    const { save } = renderUsersTab();
    save.mutationFn.mockRejectedValueOnce(new Error(ADMIN_RECORD_CHANGED_MESSAGE));
    const lastName = await openUserEditor(user);

    await user.clear(lastName);
    await user.type(lastName, "Новая");
    await user.click(screen.getByRole("button", { name: "Сохранить изменения" }));

    expect(await screen.findByText("Запись изменил другой администратор")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Показать свежие данные" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Отмена" })).toBeInTheDocument();
    expect(lastName).toHaveValue("Новая");
    expect(save.calls[0]).toMatchObject({ id: USER.id, expectedUpdatedAt: OLD_VERSION });

    await user.click(screen.getByRole("button", { name: "Показать свежие данные" }));
    const confirm = await screen.findByRole("alertdialog");
    expect(within(confirm).getByText("Показать свежие данные?")).toBeInTheDocument();
    await user.click(within(confirm).getByRole("button", { name: "Продолжить редактирование" }));
    expect(lastName).toHaveValue("Новая");

    await user.click(screen.getByRole("button", { name: "Показать свежие данные" }));
    const reloadConfirm = await screen.findByRole("alertdialog");
    await user.click(within(reloadConfirm).getByRole("button", { name: "Показать свежие данные" }));

    await waitFor(() => {
      expect(screen.getByLabelText(/^Фамилия/)).toHaveValue("Свежина");
    });
    expect(screen.queryByText("Запись изменил другой администратор")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Сохранить изменения" }));
    await waitFor(() => {
      expect(save.calls).toHaveLength(2);
    });
    expect(save.calls[1]).toMatchObject({
      id: USER.id,
      lastName: "Свежина",
      expectedUpdatedAt: NEW_VERSION,
    });
  });

  it("loads fresh data without asking when nothing was typed and closes on Cancel", async () => {
    const user = userEvent.setup();
    const { save } = renderUsersTab();
    save.mutationFn.mockRejectedValueOnce(new Error(ADMIN_RECORD_CHANGED_MESSAGE));
    await openUserEditor(user);
    await user.click(screen.getByRole("button", { name: "Сохранить изменения" }));

    expect(await screen.findByText("Запись изменил другой администратор")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Показать свежие данные" }));
    await waitFor(() => {
      expect(screen.getByLabelText(/^Фамилия/)).toHaveValue("Свежина");
    });
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();

    save.mutationFn.mockRejectedValueOnce(new Error(ADMIN_RECORD_CHANGED_MESSAGE));
    const lastName = screen.getByLabelText(/^Фамилия/);
    await user.clear(lastName);
    await user.type(lastName, "Черновик");
    await user.click(screen.getByRole("button", { name: "Сохранить изменения" }));
    expect(await screen.findByText("Запись изменил другой администратор")).toBeInTheDocument();

    // Typed input is not dropped silently: Cancel asks, as Escape does.
    await user.click(screen.getByRole("button", { name: "Отмена" }));
    const keep = await screen.findByRole("alertdialog");
    await user.click(within(keep).getByRole("button", { name: "Продолжить редактирование" }));
    await waitFor(() => {
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    });
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(lastName).toHaveValue("Черновик");

    await user.click(screen.getByRole("button", { name: "Отмена" }));
    const discard = await screen.findByRole("alertdialog");
    await user.click(within(discard).getByRole("button", { name: "Сбросить правки" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
  });
});

const LEAD: AdminUserView = {
  id: "u-lead",
  name: "Alice L.",
  lastName: "L.",
  firstName: "Alice",
  middleName: null,
  position: null,
  email: "alice@example.com",
  role: "lead",
  groupId: "g1",
  department: "Альфа",
  isActive: true,
  updatedAt: OLD_VERSION,
};

const PRODUCT: AdminProductView = {
  id: "p1",
  name: "Test Product",
  leadOwnerId: LEAD.id,
  stages: [],
  status: "active",
  updatedAt: OLD_VERSION,
};

const freshProductSnapshot: AdminSnapshot = {
  users: [
    {
      id: LEAD.id,
      email: LEAD.email,
      name: LEAD.name,
      lastName: LEAD.lastName,
      firstName: LEAD.firstName,
      middleName: null,
      position: null,
      role: "lead",
      reportingGroupId: LEAD.groupId,
      reportingGroupName: LEAD.department,
      isActive: true,
      updatedAt: new Date(OLD_VERSION),
    },
  ],
  groups: [],
  projects: [
    {
      id: PRODUCT.id,
      name: "Fresh Product",
      archived: false,
      leadId: LEAD.id,
      leadName: LEAD.name,
      updatedAt: new Date(NEW_VERSION),
    },
  ],
  periods: [],
  reminderRules: [],
  reminderExecutions: [],
  policies: [],
};

function renderProductsTab() {
  const { proxy, captured } = createMockTRPC([
    { path: ["admin", "listStageAssignmentCounts"], query: [] },
    { path: ["admin", "listProductGroupOwnership"], query: [] },
    { path: ["admin", "saveProject"], mutation: true },
    { path: ["admin", "deleteProject"], mutation: true },
    { path: ["admin", "snapshot"], query: freshProductSnapshot },
  ]);
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={qc}>
      <TRPCProxyContext.Provider value={proxy}>
        <ProductsTab products={[PRODUCT]} users={[LEAD]} />
      </TRPCProxyContext.Provider>
    </QueryClientProvider>,
  );
  return { save: expectDefined(captured["admin.saveProject"]) };
}

describe("Admin record version conflict — products and activities", () => {
  it("reloads a fresh product version and sends it on the next save", async () => {
    const user = userEvent.setup();
    const { save } = renderProductsTab();
    save.mutationFn.mockRejectedValueOnce(new Error(ADMIN_RECORD_CHANGED_MESSAGE));

    await user.click(screen.getByRole("button", { name: "Edit Test Product" }));
    const name = screen.getByLabelText(/product name/i);
    await user.clear(name);
    await user.type(name, "Changed Product");
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    expect(
      await screen.findByText("Another administrator changed this record"),
    ).toBeInTheDocument();
    expect(name).toHaveValue("Changed Product");
    expect(save.calls[0]).toMatchObject({ id: PRODUCT.id, expectedUpdatedAt: OLD_VERSION });

    await user.click(screen.getByRole("button", { name: "Show latest data" }));
    const confirm = await screen.findByRole("alertdialog");
    await user.click(within(confirm).getByRole("button", { name: "Show latest data" }));
    await waitFor(() => {
      expect(screen.getByLabelText(/product name/i)).toHaveValue("Fresh Product");
    });

    await user.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => {
      expect(save.calls).toHaveLength(2);
    });
    expect(save.calls[1]).toMatchObject({
      id: PRODUCT.id,
      name: "Fresh Product",
      expectedUpdatedAt: NEW_VERSION,
    });
  });

  it("reloads a fresh activity version and sends it on the next save", async () => {
    const user = userEvent.setup();
    const baseActivity = {
      id: "a1",
      name: "Old Activity",
      groupId: "g1",
      linkedProducts: [],
      jiraAccounts: [],
      archived: false,
      leadIds: [],
      updatedAt: new Date(OLD_VERSION),
    };
    const state = { activities: [baseActivity] };
    const { proxy, captured } = createMockTRPC([
      { path: ["projectActivity", "list"], query: () => state.activities },
      { path: ["projectActivity", "create"], mutation: true },
      { path: ["projectActivity", "update"], mutation: true },
      { path: ["projectActivity", "archive"], mutation: true },
      { path: ["projectActivity", "attachLead"], mutation: true },
      { path: ["projectActivity", "detachLead"], mutation: true },
    ]);
    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    render(
      <QueryClientProvider client={qc}>
        <TRPCProxyContext.Provider value={proxy}>
          <ActivitiesTab groups={[{ ...GROUP, id: "g1" }]} users={[]} products={[]} />
        </TRPCProxyContext.Provider>
      </QueryClientProvider>,
    );
    const update = expectDefined(captured["projectActivity.update"]);
    update.mutationFn.mockRejectedValueOnce(new Error(ADMIN_RECORD_CHANGED_MESSAGE));

    await user.click(await screen.findByRole("button", { name: "Edit Old Activity" }));
    const name = screen.getByLabelText("Activity Name");
    await user.clear(name);
    await user.type(name, "Changed Activity");
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    expect(
      await screen.findByText("Another administrator changed this record"),
    ).toBeInTheDocument();
    expect(name).toHaveValue("Changed Activity");
    expect(update.calls[0]).toMatchObject({ id: "a1", expectedUpdatedAt: OLD_VERSION });

    state.activities = [
      {
        ...baseActivity,
        name: "Fresh Activity",
        updatedAt: new Date(NEW_VERSION),
      },
    ];
    await user.click(screen.getByRole("button", { name: "Show latest data" }));
    const confirm = await screen.findByRole("alertdialog");
    await user.click(within(confirm).getByRole("button", { name: "Show latest data" }));
    await waitFor(() => {
      expect(screen.getByLabelText("Activity Name")).toHaveValue("Fresh Activity");
    });

    await user.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => {
      expect(update.calls).toHaveLength(2);
    });
    expect(update.calls[1]).toMatchObject({
      id: "a1",
      name: "Fresh Activity",
      expectedUpdatedAt: NEW_VERSION,
    });
  });

  it("reloads a fresh group version and sends it on the next save", async () => {
    const user = userEvent.setup();
    const oldGroup: AdminGroupView = {
      id: "g1",
      name: "Old Group",
      description: null,
      archived: false,
      headUserId: null,
      updatedAt: OLD_VERSION,
    };
    const freshGroupSnapshot: AdminSnapshot = {
      users: [],
      groups: [
        {
          id: "g1",
          name: "Fresh Group",
          description: null,
          archived: false,
          headUserId: null,
          updatedAt: new Date(NEW_VERSION),
        },
      ],
      projects: [],
      periods: [],
      reminderRules: [],
      reminderExecutions: [],
      policies: [],
    };
    const { proxy, captured } = createMockTRPC([
      { path: ["admin", "snapshot"], query: freshGroupSnapshot },
      { path: ["admin", "saveReportingGroup"], mutation: true },
      { path: ["admin", "archiveReportingGroup"], mutation: true },
      { path: ["admin", "listGroupProducts"], query: [] },
      { path: ["admin", "listProductGroupOwnership"], query: [] },
      { path: ["admin", "attachProductToGroup"], mutation: true },
      { path: ["admin", "detachProductFromGroup"], mutation: true },
      { path: ["admin", "listProductGroups"] },
      { path: ["admin", "getSettings"] },
      { path: ["admin", "getOrganization"] },
      { path: ["org", "getPublic"] },
      { path: ["auth", "me"] },
      { path: ["weeklyReport", "get"] },
    ]);
    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    render(
      <QueryClientProvider client={qc}>
        <TRPCProxyContext.Provider value={proxy}>
          <GroupsTab groups={[oldGroup]} users={[]} products={[]} />
        </TRPCProxyContext.Provider>
      </QueryClientProvider>,
    );
    const save = expectDefined(captured["admin.saveReportingGroup"]);
    save.mutationFn.mockRejectedValueOnce(new Error(ADMIN_RECORD_CHANGED_MESSAGE));

    await user.click(screen.getByRole("button", { name: "Edit Old Group" }));
    const name = screen.getByLabelText(/^name$/i);
    await user.clear(name);
    await user.type(name, "Changed Group");
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    expect(
      await screen.findByText("Another administrator changed this record"),
    ).toBeInTheDocument();
    expect(name).toHaveValue("Changed Group");
    expect(save.calls[0]).toMatchObject({ id: "g1", expectedUpdatedAt: OLD_VERSION });

    await user.click(screen.getByRole("button", { name: "Show latest data" }));
    const confirm = await screen.findByRole("alertdialog");
    await user.click(within(confirm).getByRole("button", { name: "Show latest data" }));
    await waitFor(() => {
      expect(screen.getByLabelText(/^name$/i)).toHaveValue("Fresh Group");
    });

    await user.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => {
      expect(save.calls).toHaveLength(2);
    });
    expect(save.calls[1]).toMatchObject({
      id: "g1",
      name: "Fresh Group",
      expectedUpdatedAt: NEW_VERSION,
    });
  });
});
