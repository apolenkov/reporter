import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ADMIN_RECORD_CHANGED_MESSAGE } from "@weeklyreport/shared";
import { toast } from "sonner";
import { afterEach, describe, expect, it, vi } from "vitest";

import { showOnPhone } from "../../../../shared/hooks/viewport/show-on-phone.test-support";
import { TRPCProxyContext } from "../../../../shared/lib/trpc/trpc-context";
import { createMockTRPC } from "../../../../test-utils/mock-trpc";
import type { AdminUserView } from "../../model/admin-types/admin-types";
import { StageAssignmentEditor } from "./stage-assignment-editor";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

afterEach(() => {
  vi.unstubAllGlobals();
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
function renderEditor(initial: string | null, names = ["Design"]) {
  const stored = { userId: initial };
  const { proxy, captured } = createMockTRPC([
    {
      path: ["admin", "listStages"],
      query: names.map((name, sortOrder) => ({ id: name.toLowerCase(), name, sortOrder })),
    },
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
  const refuseBecauseTheyNowHold = (userId: string | null) => () => {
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

    await user.click(screen.getByRole("checkbox", { name: "Design" }));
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

    await user.click(screen.getByRole("checkbox", { name: "Design" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Another administrator changed this record. The list is up to date now",
    );
    await waitFor(() => {
      expect(select).toHaveValue("u-theirs");
    });
    expect(remove?.mock.calls[0]?.[0]).toEqual({ id: "a-1", expectedUserId: "u-mine" });
    expect(within(screen.getByRole("alert")).queryByRole("button")).not.toBeInTheDocument();
  });
});

async function phone(initial: string | null, stages?: string[]) {
  const user = userEvent.setup();
  showOnPhone();
  const fixture = renderEditor(initial, stages);
  await user.click(await screen.findByRole("button", { name: "Edit stages" }));
  const sheet = within(screen.getByRole("dialog"));
  const check = (name: string) => user.click(sheet.getByRole("checkbox", { name }));
  const done = () => user.click(sheet.getByRole("button", { name: "Done" }));
  const pick = (name: string) =>
    user.selectOptions(
      sheet.getByRole("combobox", { name: `Assign ${name} stage for Reference product` }),
      "u-mine",
    );
  return { ...fixture, user, sheet, check, done, pick };
}

describe("phone stage changes", () => {
  it("keeps a refused pick separate from the current lead and requires explicit confirmation", async () => {
    const { captured, refuseBecauseTheyNowHold, user, sheet, check, pick, done } =
      await phone(null);
    const save = captured["admin.saveStageAssignment"]?.mutationFn;
    save?.mockImplementationOnce(refuseBecauseTheyNowHold("u-theirs"));
    await check("Design");
    await pick("Design");
    await done();
    expect(await sheet.findByText("Current: Orlova N.", {}, { timeout: 900 })).toBeVisible();
    expect(sheet.getByRole("combobox")).toHaveValue("u-mine");
    await done();
    expect(save).toHaveBeenCalledTimes(1);
    await user.click(sheet.getByRole("button", { name: "Assign Petrov A. anyway" }));
    await waitFor(() => {
      expect(save).toHaveBeenCalledTimes(2);
    });
    expect(save?.mock.calls[1]?.[0]).toMatchObject({
      userId: "u-mine",
      expectedUserId: "u-theirs",
    });
  });

  it("retries a refused removal against the fresh lead and accepts an already deleted stage", async () => {
    const { captured, refuseBecauseTheyNowHold, user, sheet, check, done } = await phone("u-mine");
    const remove = captured["admin.deleteStageAssignment"]?.mutationFn;
    remove
      ?.mockImplementationOnce(refuseBecauseTheyNowHold("u-theirs"))
      .mockImplementationOnce(refuseBecauseTheyNowHold(null));
    await check("Design");
    await done();
    expect(await sheet.findByText("Current: Orlova N.", {}, { timeout: 900 })).toBeVisible();
    await done();
    expect(remove).toHaveBeenCalledTimes(1);
    await user.click(sheet.getByRole("button", { name: "Remove anyway" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    expect(remove?.mock.calls[1]?.[0]).toEqual({ id: "a-1", expectedUserId: "u-theirs" });
    expect(remove).toHaveBeenCalledTimes(2);
  });

  it("keeps the re-checked stage on the refused pick and writes nothing before confirmation", async () => {
    const { captured, refuseBecauseTheyNowHold, user, sheet, check, done } = await phone("u-mine");
    const remove = captured["admin.deleteStageAssignment"]?.mutationFn;
    const save = captured["admin.saveStageAssignment"]?.mutationFn;
    remove?.mockImplementationOnce(refuseBecauseTheyNowHold("u-theirs"));
    await check("Design");
    await done();
    expect(await sheet.findByText("Current: Orlova N.", {}, { timeout: 900 })).toBeVisible();

    // The administrator re-checks the disputed stage instead of deciding.
    await check("Design");

    expect(sheet.getByRole("checkbox", { name: "Design" })).toBeChecked();
    expect(sheet.getByRole("combobox")).toHaveValue("u-mine");
    expect(sheet.getByText("Current: Orlova N.")).toBeVisible();
    expect(sheet.queryByText("Current: Petrov A.")).toBeNull();
    expect(sheet.queryByRole("button", { name: "Remove anyway" })).toBeNull();

    // Done passes a conflicted stage: it neither removes the new holder nor
    // re-writes the pick until the explicit confirmation below.
    await done();
    expect(remove).toHaveBeenCalledTimes(1);
    expect(save).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    await user.click(sheet.getByRole("button", { name: "Assign Petrov A. anyway" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    expect(save?.mock.calls[0]?.[0]).toMatchObject({
      projectId: "p-1",
      stageId: "design",
      userId: "u-mine",
      expectedUserId: "u-theirs",
    });
    expect(remove).toHaveBeenCalledTimes(1);
  });

  it("names the disputed stage above Done and lets the administrator keep the current lead", async () => {
    const { captured, refuseBecauseTheyNowHold, user, sheet, check, pick, done } =
      await phone(null);
    const save = captured["admin.saveStageAssignment"]?.mutationFn;
    save?.mockImplementationOnce(refuseBecauseTheyNowHold("u-theirs"));
    await check("Design");
    await pick("Design");
    await done();
    const hint = "Waiting for your decision: Design";
    expect(await sheet.findByText(hint, {}, { timeout: 900 })).toBeVisible();
    await user.click(sheet.getByRole("button", { name: "Keep as it is" }));
    expect(sheet.queryByText(hint)).toBeNull();
    expect(sheet.queryByRole("alert")).toBeNull();
    expect(sheet.getByRole("combobox")).toHaveValue("u-theirs");
    await done();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(save).toHaveBeenCalledTimes(1);
  });

  it("stays open when the administrator unchecks a disputed stage that is already free", async () => {
    const { captured, refuseBecauseTheyNowHold, sheet, check, pick, done } =
      await phone("u-theirs");
    const save = captured["admin.saveStageAssignment"]?.mutationFn;
    save?.mockImplementationOnce(refuseBecauseTheyNowHold(null));
    await pick("Design");
    await done();
    expect(await sheet.findByText("Current: Not needed", {}, { timeout: 900 })).toBeVisible();
    await check("Design");
    expect(sheet.queryByRole("alert")).toBeNull();
    expect(sheet.getByRole("checkbox", { name: "Design" })).not.toBeChecked();
    await done();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(captured["admin.deleteStageAssignment"]?.mutationFn).not.toHaveBeenCalled();
  });

  it("continues past the failed middle stage and only resends that one on Done", async () => {
    const stages = ["Design", "Build", "Test"];
    const { captured, check, pick, done } = await phone(null, stages);
    const save = captured["admin.saveStageAssignment"]?.mutationFn;
    save?.mockResolvedValueOnce({}).mockRejectedValueOnce(new Error("offline"));
    for (const name of stages) {
      await check(name);
      await pick(name);
    }
    await done();
    await waitFor(
      () => {
        expect(save).toHaveBeenCalledTimes(3);
      },
      { timeout: 900 },
    );
    await done();
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    expect(save?.mock.calls).toHaveLength(4);
    for (const [index, stageId] of ["design", "build", "test", "build"].entries()) {
      expect(save?.mock.calls[index]?.[0]).toMatchObject({ stageId });
    }
  });
});
