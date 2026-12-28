// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { useQuery } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useContext } from "react";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { OpenSetupStepContext } from "../../../../shared/hooks/query/use-open-setup-step";
import { SetupEmptyState } from "../../../../shared/ui/feedback/admin-states/setup-empty-state";
import { makeQueryState } from "../../../../test-utils/query-state";
import type { AdminTab } from "../../model/admin-tab-dependencies";
import { AdminPanel } from "./admin-panel";
import { AdminPanelContent } from "./admin-panel-content";

vi.mock("@tanstack/react-query", () => ({ useQuery: vi.fn() }));
vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));
vi.mock("../../../../shared/lib/trpc/trpc-context", () => ({
  useTRPC: () => ({
    admin: {
      pendingReopenCount: { queryOptions: () => ({ queryKey: ["admin.pendingReopenCount"] }) },
      dlqCount: { queryOptions: () => ({ queryKey: ["admin.dlqCount"] }) },
      listPeriodsByState: {
        queryOptions: ({ bucket }: { bucket: string }) => ({
          queryKey: ["admin.listPeriodsByState", bucket],
        }),
      },
      snapshot: {
        queryOptions: () => ({ queryKey: ["admin.snapshot"] }),
      },
      getSettings: {
        queryOptions: () => ({ queryKey: ["admin.getSettings"] }),
      },
    },
  }),
}));
vi.mock("./admin-panel-content", () => ({
  AdminPanelContent: vi.fn(() => null),
}));

const EMPTY_SNAPSHOT = {
  users: [],
  groups: [],
  projects: [],
  periods: [],
  reminderRules: [],
  reminderExecutions: [],
  policies: [],
};

function OpenStep() {
  return <output>{useContext(OpenSetupStepContext)}</output>;
}

interface QueryOptions {
  readonly enabled?: boolean;
  readonly queryKey: readonly string[];
}

const isSnapshot = (options: unknown): boolean =>
  (options as QueryOptions).queryKey[0] === "admin.snapshot";

function queryEnabled(key: string): boolean | undefined {
  const call = vi
    .mocked(useQuery)
    .mock.calls.find(([options]) => (options as QueryOptions).queryKey[0] === key);
  return (call?.[0] as QueryOptions | undefined)?.enabled;
}

describe("AdminPanel query gating", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useQuery).mockReturnValue(makeQueryState({ data: undefined }));
  });

  it.each([
    ["users", true, false],
    ["groups", true, false],
    ["products", true, false],
    ["activities", true, false],
    ["periods", true, true],
    ["reminders", true, true],
    ["reopen", false, false],
    ["jobs", false, false],
    ["actions", true, false],
    ["ai", false, false],
    ["settings", false, true],
  ] as const)(
    "%s wires snapshot=%s and settings=%s into query options",
    (activeTab, snapshot, settings) => {
      render(<AdminPanel activeTab={activeTab} />);
      expect(queryEnabled("admin.snapshot")).toBe(snapshot);
      expect(queryEnabled("admin.getSettings")).toBe(settings);
    },
  );

  it("requests open periods before the snapshot resolves and reuses both count queries", () => {
    render(<AdminPanel activeTab="users" />);
    expect(useQuery).toHaveBeenCalledWith({ queryKey: ["admin.listPeriodsByState", "open"] });
    expect(queryEnabled("admin.pendingReopenCount")).toBe(false);
    expect(queryEnabled("admin.dlqCount")).toBe(false);
  });

  it("does not report disabled parent query errors", async () => {
    vi.mocked(useQuery).mockReturnValue(
      makeQueryState({
        data: undefined,
        error: new Error("must stay silent"),
      }),
    );

    render(<AdminPanel activeTab={"jobs" satisfies AdminTab} />);

    await waitFor(() => {
      expect(toast.error).not.toHaveBeenCalled();
    });
  });

  it("leaves a failed first load to the tab, without a second message", async () => {
    vi.mocked(useQuery).mockImplementation((options) =>
      makeQueryState({
        data: undefined,
        error: isSnapshot(options) ? new Error("snapshot unavailable") : null,
      }),
    );

    render(<AdminPanel activeTab={"users" satisfies AdminTab} />);

    await waitFor(() => {
      expect(vi.mocked(AdminPanelContent)).toHaveBeenCalled();
    });
    expect(vi.mocked(AdminPanelContent).mock.lastCall?.[0]).toMatchObject({ snapshotError: true });
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("tells the tab which step of the first launch is open", () => {
    vi.mocked(useQuery).mockReturnValue(makeQueryState({ data: EMPTY_SNAPSHOT }));
    vi.mocked(AdminPanelContent).mockImplementation(() => <OpenStep />);

    render(<AdminPanel activeTab={"periods" satisfies AdminTab} />);

    expect(screen.getByRole("status")).toHaveTextContent("groups");
    expect(screen.getByText("Add a period").closest("li")).toHaveTextContent("You are here");
    expect(screen.queryByRole("link", { name: "Add a period" })).toBeNull();
    expect(screen.getByRole("link", { name: "Create a group" })).toHaveAttribute(
      "href",
      "/admin?tab=groups",
    );
  });

  it("offers no action in an empty block until the first-launch data is loaded", () => {
    vi.mocked(useQuery).mockReturnValue(makeQueryState({ data: undefined }));
    vi.mocked(AdminPanelContent).mockImplementation(() => (
      <SetupEmptyState title="No periods" addLabel="Add period" onAdd={vi.fn()} />
    ));

    render(<AdminPanel activeTab={"periods" satisfies AdminTab} />);

    expect(screen.getByText("No periods")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add period" })).toBeNull();
  });

  it("keeps the loaded data when a refresh fails and offers a retry", () => {
    const refetch = vi.fn(() => Promise.resolve());
    const settings = { defaultTimezone: "Europe/Moscow" };
    vi.mocked(useQuery).mockImplementation((options) =>
      isSnapshot(options)
        ? makeQueryState({ data: undefined })
        : makeQueryState({ data: settings, error: new Error("offline"), refetch }),
    );

    render(<AdminPanel activeTab={"settings" satisfies AdminTab} />);

    expect(vi.mocked(AdminPanelContent).mock.lastCall?.[0]).toMatchObject({
      settings,
      settingsError: false,
    });
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });
});
