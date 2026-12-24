import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ADMIN_RECORD_CHANGED_MESSAGE } from "@weeklyreport/shared";
import { toast } from "sonner";
import { afterEach, describe, expect, it, vi } from "vitest";

import { TRPCProxyContext } from "../../../../shared/lib/trpc/trpc-context";
import { createMockTRPC } from "../../../../test-utils/mock-trpc";
import type { AdminUserView } from "../../model/admin-types/admin-types";
import { StageAssignmentEditor } from "./stage-assignment-editor";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

afterEach(() => {
  vi.clearAllMocks();
});

function lead(id: string, lastName: string, firstName: string): AdminUserView {
  return {
    id,
    name: `${lastName} ${firstName}`,
    lastName,
    firstName,
    middleName: null,
    position: null,
    email: `${id}@example.com`,
    role: "lead",
    groupId: "g-1",
    department: "Eng",
    isActive: true,
  };
}

const LEADS = [lead("u-mine", "Petrov", "Alex"), lead("u-theirs", "Orlova", "Nina")];

// The server side of the slot: another administrator's write lands in it just
// before this one is refused.
function renderEditor(initial: string | null) {
  const stored = { userId: initial };
  const { proxy, captured } = createMockTRPC([
    { path: ["admin", "listStages"], query: [{ id: "design", name: "Design", sortOrder: 1 }] },
    {
      path: ["admin", "listStageAssignments"],
      queryByInput: () =>
        stored.userId === null
          ? []
          : [{ id: "a-1", userId: stored.userId, stageId: "design", projectId: "p-1" }],
    },
    { path: ["admin", "listProductGroups"], queryByInput: () => [{ id: "g-1", name: "Group" }] },
    { path: ["admin", "listStageAssignmentCounts"] },
    { path: ["admin", "saveStageAssignment"], mutation: true },
    { path: ["admin", "deleteStageAssignment"], mutation: true },
  ]);
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={queryClient}>
      <TRPCProxyContext.Provider value={proxy}>
        <StageAssignmentEditor projectId="p-1" projectName="Reference product" leads={LEADS} />
      </TRPCProxyContext.Provider>
    </QueryClientProvider>,
  );
  const refuseBecauseTheyNowHold = (userId: string) => () => {
    stored.userId = userId;
    return Promise.reject(new Error(ADMIN_RECORD_CHANGED_MESSAGE));
  };
  return { captured, refuseBecauseTheyNowHold };
}

const findSelect = () =>
  screen.findByRole("combobox", { name: "Assign Design stage for Reference product" });

describe("StageAssignmentEditor — another administrator changed the slot", () => {
  it("shows the refusal and the fresh assignee, and keeps the refused pick", async () => {
    const user = userEvent.setup();
    const { captured, refuseBecauseTheyNowHold } = renderEditor(null);
    const save = captured["admin.saveStageAssignment"]?.mutationFn;
    save?.mockImplementationOnce(refuseBecauseTheyNowHold("u-theirs"));
    const select = await findSelect();

    await user.selectOptions(select, "u-mine");

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Another administrator changed this record");
    expect(alert).toHaveTextContent("Design stage: your choice, Petrov A., was not saved.");
    await waitFor(() => {
      expect(select).toHaveValue("u-theirs");
    });
    expect(toast.error).toHaveBeenCalledWith(
      "Another administrator changed this record. The list is up to date now: check the record and try again.",
    );
    expect(save?.mock.calls[0]?.[0]).toMatchObject({ userId: "u-mine", expectedUserId: null });

    await user.click(within(alert).getByRole("button", { name: "Assign Petrov A. anyway" }));

    expect(save?.mock.calls[1]?.[0]).toMatchObject({
      userId: "u-mine",
      stageId: "design",
      projectId: "p-1",
      expectedUserId: "u-theirs",
    });
    await waitFor(() => {
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });
  });

  it("shows a refused removal and the assignee who holds the slot now", async () => {
    const user = userEvent.setup();
    const { captured, refuseBecauseTheyNowHold } = renderEditor("u-mine");
    const remove = captured["admin.deleteStageAssignment"]?.mutationFn;
    remove?.mockImplementationOnce(refuseBecauseTheyNowHold("u-theirs"));
    const select = await findSelect();

    await user.selectOptions(select, "");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Another administrator changed this record. The list is up to date now",
    );
    await waitFor(() => {
      expect(select).toHaveValue("u-theirs");
    });
    expect(remove?.mock.calls[0]?.[0]).toEqual({ id: "a-1", expectedUserId: "u-mine" });
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});
