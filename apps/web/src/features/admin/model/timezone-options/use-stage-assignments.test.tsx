import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { ADMIN_RECORD_CHANGED_MESSAGE } from "@weeklyreport/shared";
import type { ReactNode } from "react";
import { toast } from "sonner";
import { afterEach, describe, expect, it, vi } from "vitest";

import { TRPCProxyContext } from "../../../../shared/lib/trpc/trpc-context";
import { createMockTRPC } from "../../../../test-utils/mock-trpc";
import type { AdminUserView } from "../admin-types/admin-types";
import { useStageAssignmentData, useStageAssignmentMutations } from "./use-stage-assignments";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

afterEach(() => {
  vi.clearAllMocks();
});

const PROJECT_ID = "p-1";
const GROUP_ID = "g-1";

const leads: readonly AdminUserView[] = [
  {
    id: "u-1",
    name: "Alice Lead",
    lastName: "Alice",
    firstName: "Lead",
    middleName: null,
    position: null,
    email: "alice@example.com",
    role: "lead",
    groupId: GROUP_ID,
    department: "Eng",
    isActive: true,
  },
  {
    id: "u-2",
    name: "Bob Else",
    lastName: "Bob",
    firstName: "Else",
    middleName: null,
    position: null,
    email: "bob@example.com",
    role: "lead",
    groupId: "g-other",
    department: "Eng",
    isActive: true,
  },
];

function renderHookInProvider(descriptors: Parameters<typeof createMockTRPC>[0]) {
  const { proxy } = createMockTRPC(descriptors);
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
  const rendered = renderHook(() => useStageAssignmentData(PROJECT_ID, leads), {
    wrapper: Wrapper,
  });
  return { ...rendered, qc };
}

function renderMutationHook() {
  const { proxy, captured } = createMockTRPC([
    { path: ["admin", "listStageAssignments"] },
    { path: ["admin", "listStageAssignmentCounts"] },
    { path: ["admin", "saveStageAssignment"], mutation: true },
    { path: ["admin", "deleteStageAssignment"], mutation: true },
  ]);
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const assignmentKey = proxy.admin.listStageAssignments.queryKey({
    projectId: PROJECT_ID,
  });
  const countsKey = proxy.admin.listStageAssignmentCounts.queryKey();
  qc.setQueryData(assignmentKey, []);
  qc.setQueryData(countsKey, []);

  function Wrapper({ children }: { readonly children: ReactNode }) {
    return (
      <QueryClientProvider client={qc}>
        <TRPCProxyContext.Provider value={proxy}>{children}</TRPCProxyContext.Provider>
      </QueryClientProvider>
    );
  }

  const rendered = renderHook(() => useStageAssignmentMutations(), {
    wrapper: Wrapper,
  });
  return { ...rendered, captured, qc, assignmentKey, countsKey };
}

const SAVE_INPUT = {
  userId: "00000000-0000-4000-8000-000000000001",
  stageId: "00000000-0000-4000-8000-000000000002",
  projectId: PROJECT_ID,
};
const DELETE_INPUT = { id: "00000000-0000-4000-8000-000000000003" };

function baseDescriptors() {
  return [
    { path: ["admin", "listStages"], query: [] },
    {
      path: ["admin", "listStageAssignments"],
      queryByInput: () => [],
    },
  ] as Parameters<typeof createMockTRPC>[0];
}

describe("useStageAssignmentData — lead scoping", () => {
  it("scopes the picker to the product's owning group", async () => {
    const { result } = renderHookInProvider([
      ...baseDescriptors(),
      {
        path: ["admin", "listProductGroups"],
        queryByInput: () => [{ id: GROUP_ID, name: "Platform" }],
      },
    ]);

    await waitFor(() => {
      expect(result.current.filteredLeads).toHaveLength(1);
    });
    expect(result.current.filteredLeads[0]?.id).toBe("u-1");
  });

  it("fails closed with no selectable leads when the group query fails", async () => {
    const { result } = renderHookInProvider([
      ...baseDescriptors(),
      {
        path: ["admin", "listProductGroups"],
        queryByInput: () => Promise.reject(new Error("ownership failed")),
      },
    ]);

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });
    expect(result.current.isError).toBe(true);
    expect(result.current.filteredLeads).toEqual([]);
  });

  it("fails closed with no selectable leads while ownership data is missing", async () => {
    const { result } = renderHookInProvider([
      ...baseDescriptors(),
      {
        path: ["admin", "listProductGroups"],
        queryByInput: () => [],
      },
    ]);

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });
    expect(result.current.isError).toBe(false);
    expect(result.current.filteredLeads).toEqual([]);
    expect(result.current.filteredLeads).not.toEqual(leads);
  });

  it("retries every stage read when refetch is called", async () => {
    const stages = vi.fn(() => []);
    const assignments = vi.fn(() => []);
    const groups = vi.fn(() => []);
    const { result } = renderHookInProvider([
      { path: ["admin", "listStages"], query: stages },
      { path: ["admin", "listStageAssignments"], query: assignments },
      { path: ["admin", "listProductGroups"], query: groups },
    ]);

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });
    const before = [
      stages.mock.calls.length,
      assignments.mock.calls.length,
      groups.mock.calls.length,
    ];
    act(() => {
      result.current.refetch();
    });
    await waitFor(() => {
      expect(stages.mock.calls.length).toBeGreaterThan(before[0] ?? 0);
      expect(assignments.mock.calls.length).toBeGreaterThan(before[1] ?? 0);
      expect(groups.mock.calls.length).toBeGreaterThan(before[2] ?? 0);
    });
  });

  it("keeps loaded stage data and exposes stale timing when a refresh fails", async () => {
    let reads = 0;
    const { result, qc } = renderHookInProvider([
      {
        path: ["admin", "listStages"],
        query: () => {
          reads += 1;
          return reads === 1
            ? [{ id: "design", name: "Design", sortOrder: 1 }]
            : Promise.reject(new Error("refresh failed"));
        },
      },
      { path: ["admin", "listStageAssignments"], queryByInput: () => [] },
      {
        path: ["admin", "listProductGroups"],
        queryByInput: () => [{ id: GROUP_ID, name: "Platform" }],
      },
    ]);
    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });
    expect(result.current.stages).toHaveLength(1);

    await act(async () => {
      await qc.invalidateQueries();
    });

    expect(result.current.stages).toHaveLength(1);
    expect(result.current.isError).toBe(false);
    await waitFor(() => {
      expect(result.current.stale).toMatchObject({ retrying: false });
    });
    expect(result.current.stale?.updatedAt).toEqual(expect.any(Number));
  });
});

describe("useStageAssignmentMutations", () => {
  it("save success invalidates assignment and coverage queries and shows a success toast", async () => {
    const hook = renderMutationHook();

    await act(async () => {
      await hook.result.current.saveMut.mutateAsync(SAVE_INPUT);
    });

    await waitFor(() => {
      expect(hook.qc.getQueryState(hook.assignmentKey)?.isInvalidated).toBe(true);
      expect(hook.qc.getQueryState(hook.countsKey)?.isInvalidated).toBe(true);
    });
    expect(toast.success).toHaveBeenCalledWith("Stage assignment saved");
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("delete success invalidates assignment and coverage queries and shows a success toast", async () => {
    const hook = renderMutationHook();

    await act(async () => {
      await hook.result.current.deleteMut.mutateAsync(DELETE_INPUT);
    });

    await waitFor(() => {
      expect(hook.qc.getQueryState(hook.assignmentKey)?.isInvalidated).toBe(true);
      expect(hook.qc.getQueryState(hook.countsKey)?.isInvalidated).toBe(true);
    });
    expect(toast.success).toHaveBeenCalledWith("Stage assignment removed");
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("save failure shows the server error without invalidating queries", async () => {
    const hook = renderMutationHook();
    hook.captured["admin.saveStageAssignment"]?.mutationFn.mockRejectedValue(
      new Error("save failed"),
    );

    await act(async () => {
      await expect(hook.result.current.saveMut.mutateAsync(SAVE_INPUT)).rejects.toThrow(
        "save failed",
      );
    });

    expect(hook.qc.getQueryState(hook.assignmentKey)?.isInvalidated).toBe(false);
    expect(hook.qc.getQueryState(hook.countsKey)?.isInvalidated).toBe(false);
    expect(toast.error).toHaveBeenCalledWith(
      "Could not save the stage assignment: Something went wrong. Try again.",
    );
    expect(toast.success).not.toHaveBeenCalled();
  });

  it.each(["save", "delete"] as const)(
    "a %s refused as stale reloads the assignments and names the reason",
    async (kind) => {
      const hook = renderMutationHook();
      hook.captured[`admin.${kind}StageAssignment`]?.mutationFn.mockRejectedValue(
        new Error(ADMIN_RECORD_CHANGED_MESSAGE),
      );

      await act(async () => {
        const write =
          kind === "save"
            ? hook.result.current.saveMut.mutateAsync(SAVE_INPUT)
            : hook.result.current.deleteMut.mutateAsync(DELETE_INPUT);
        await expect(write).rejects.toThrow(ADMIN_RECORD_CHANGED_MESSAGE);
      });

      expect(hook.qc.getQueryState(hook.assignmentKey)?.isInvalidated).toBe(true);
      expect(hook.qc.getQueryState(hook.countsKey)?.isInvalidated).toBe(true);
      expect(toast.error).toHaveBeenCalledExactlyOnceWith(
        "Another administrator changed this record. The list is up to date now: check the record and try again.",
      );
    },
  );

  it.each(["save", "delete"] as const)(
    "a %s refused as stale stays pending until the assignments are read again",
    async (kind) => {
      const reread = Promise.withResolvers<[]>();
      const read = vi.fn<() => [] | Promise<[]>>(() => reread.promise).mockReturnValueOnce([]);
      const { proxy, captured } = createMockTRPC([
        { path: ["admin", "listStageAssignments"], queryByInput: read },
        { path: ["admin", "listStageAssignmentCounts"] },
        { path: ["admin", "saveStageAssignment"], mutation: true },
        { path: ["admin", "deleteStageAssignment"], mutation: true },
      ]);
      captured[`admin.${kind}StageAssignment`]?.mutationFn.mockRejectedValue(
        new Error(ADMIN_RECORD_CHANGED_MESSAGE),
      );
      const qc = new QueryClient();
      const { result } = renderHook(
        () => ({
          list: useQuery(proxy.admin.listStageAssignments.queryOptions({ projectId: PROJECT_ID })),
          writes: useStageAssignmentMutations(),
        }),
        {
          wrapper: ({ children }: { readonly children: ReactNode }) => (
            <QueryClientProvider client={qc}>
              <TRPCProxyContext.Provider value={proxy}>{children}</TRPCProxyContext.Provider>
            </QueryClientProvider>
          ),
        },
      );
      await waitFor(() => {
        expect(result.current.list.isSuccess).toBe(true);
      });
      const pending = () => result.current.writes[`${kind}Mut`].isPending;

      act(() => {
        if (kind === "save") result.current.writes.saveMut.mutate(SAVE_INPUT);
        else result.current.writes.deleteMut.mutate(DELETE_INPUT);
      });
      await waitFor(() => {
        expect(toast.error).toHaveBeenCalledOnce();
      });
      // Lets React Query publish a settled state, had the write not waited.
      await act(() => new Promise((resolve) => setTimeout(resolve)));
      expect(read).toHaveBeenCalledTimes(2);
      expect(pending()).toBe(true);

      act(() => {
        reread.resolve([]);
      });
      await waitFor(() => {
        expect(pending()).toBe(false);
      });
    },
  );

  it("delete failure shows the server error without invalidating queries", async () => {
    const hook = renderMutationHook();
    hook.captured["admin.deleteStageAssignment"]?.mutationFn.mockRejectedValue(
      new Error("delete failed"),
    );

    await act(async () => {
      await expect(hook.result.current.deleteMut.mutateAsync(DELETE_INPUT)).rejects.toThrow(
        "delete failed",
      );
    });

    expect(hook.qc.getQueryState(hook.assignmentKey)?.isInvalidated).toBe(false);
    expect(hook.qc.getQueryState(hook.countsKey)?.isInvalidated).toBe(false);
    expect(toast.error).toHaveBeenCalledWith(
      "Could not remove the stage assignment: Something went wrong. Try again.",
    );
    expect(toast.success).not.toHaveBeenCalled();
  });
});
