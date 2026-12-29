import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { showOnPhone } from "../../../../shared/hooks/viewport/show-on-phone.test-support";
import type { AdminUserView } from "../../model/admin-types/admin-types";
import {
  useStageAssignmentData,
  useStageAssignmentMutations,
} from "../../model/timezone-options/use-stage-assignments";
import { StageAssignmentEditor } from "./stage-assignment-editor";
import { StageDrafts } from "./stage-drafts";

afterEach(() => {
  vi.unstubAllGlobals();
});

vi.mock("../../model/timezone-options/use-stage-assignments", () => ({
  useStageAssignmentData: vi.fn(),
  useStageAssignmentMutations: vi.fn(),
}));

const ELIGIBLE_LEAD: AdminUserView = {
  id: "u-eligible",
  name: "Petrov Alex",
  lastName: "Petrov",
  firstName: "Alex",
  middleName: null,
  position: null,
  email: "petrov@example.com",
  role: "lead",
  groupId: "g-1",
  department: "Eng",
  isActive: true,
};

const RETAINED_ASSIGNMENT = {
  id: "a-1",
  userId: "u-retained",
  stageId: "design",
  projectId: "product-1",
  stageName: "Design",
  userName: "Smith John Michael",
};

function mockHooks({
  assignments,
  filteredLeads,
  saveMutate = vi.fn(),
  deleteMutate = vi.fn(),
}: {
  readonly assignments: readonly (typeof RETAINED_ASSIGNMENT)[];
  readonly filteredLeads: readonly AdminUserView[];
  readonly saveMutate?: ReturnType<typeof vi.fn>;
  readonly deleteMutate?: ReturnType<typeof vi.fn>;
}) {
  vi.mocked(useStageAssignmentData).mockReturnValue({
    stages: [{ id: "design", name: "Design", sortOrder: 1 }],
    assignments: [...assignments],
    filteredLeads: [...filteredLeads],
    isLoading: false,
    isError: false,
    stale: null,
    refetch: vi.fn(),
  });
  vi.mocked(useStageAssignmentMutations).mockReturnValue({
    saveMut: { isPending: false, mutate: saveMutate, mutateAsync: saveMutate },
    deleteMut: { isPending: false, mutate: deleteMutate, mutateAsync: deleteMutate },
  } as unknown as ReturnType<typeof useStageAssignmentMutations>);
}

describe("StageAssignmentEditor", () => {
  it("keeps an unsaved requirement through collapse and only saves a named lead", () => {
    const saveMutate = vi.fn();
    mockHooks({ assignments: [], filteredLeads: [ELIGIBLE_LEAD], saveMutate });
    const editor = <StageAssignmentEditor projectId="product-1" projectName="Example" leads={[]} />;
    const view = render(<StageDrafts>{editor}</StageDrafts>);
    expect(screen.queryByRole("button", { name: "Edit stages" })).toBeNull();
    const picker = screen.getByRole("combobox");
    fireEvent.click(screen.getByRole("checkbox", { name: "Design" }));
    expect(picker).toBeEnabled();
    expect(picker).toHaveDisplayValue("Who reports?");
    expect(screen.getByText(/Choose a reporter for Design/u)).toBeVisible();
    expect(saveMutate).not.toHaveBeenCalled();
    view.rerender(<StageDrafts>{null}</StageDrafts>);
    view.rerender(<StageDrafts>{editor}</StageDrafts>);
    expect(screen.getByRole("checkbox", { name: "Design" })).toBeChecked();
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "u-eligible" } });
    expect(saveMutate).toHaveBeenCalledWith({
      stageId: "design",
      projectId: "product-1",
      userId: "u-eligible",
      expectedUserId: null,
    });
  });

  it("opens a separate stage list on the phone and keeps pending choices after Done", async () => {
    showOnPhone();
    mockHooks({ assignments: [], filteredLeads: [ELIGIBLE_LEAD] });
    render(<StageAssignmentEditor projectId="a" projectName="Example" leads={[]} />);
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(screen.getByText("No stages needed")).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: "Edit stages" }));
    const sheet = within(screen.getByRole("dialog", { name: "Stages" }));
    expect(sheet.queryByRole("combobox")).toBeNull();
    await userEvent.click(sheet.getByRole("checkbox", { name: "Design" }));
    expect(sheet.getByRole("combobox")).toBeEnabled();
    expect(sheet.getByRole("status")).toHaveTextContent("Choose a reporter for Design");
    await userEvent.click(sheet.getByRole("button", { name: "Done" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByText("Who reports?", { selector: "span" })).toBeVisible();
  });

  it("discards a changed lead or removal on Close and writes only on Done", async () => {
    showOnPhone();
    const saveMutate = vi.fn();
    const deleteMutate = vi.fn();
    mockHooks({
      assignments: [RETAINED_ASSIGNMENT],
      filteredLeads: [ELIGIBLE_LEAD],
      saveMutate,
      deleteMutate,
    });
    const view = render(
      <StageAssignmentEditor projectId="product-1" projectName="Example" leads={[]} />,
    );
    async function open() {
      await userEvent.click(screen.getByRole("button", { name: "Edit stages" }));
      return within(screen.getByRole("dialog"));
    }
    const change = await open();
    await userEvent.selectOptions(change.getByRole("combobox"), ELIGIBLE_LEAD.id);
    expect(change.getByRole("combobox")).toHaveDisplayValue("Petrov A.");
    await userEvent.click(change.getByRole("button", { name: "Close" }));
    const remove = await open();
    expect(remove.getByRole("combobox")).toHaveDisplayValue("Smith J.M.");
    await userEvent.click(remove.getByRole("checkbox"));
    await userEvent.click(remove.getByRole("button", { name: "Close" }));
    expect(saveMutate).not.toHaveBeenCalled();
    expect(deleteMutate).not.toHaveBeenCalled();
    const keep = await open();
    expect(keep.getByRole("checkbox")).toBeChecked();
    await userEvent.selectOptions(keep.getByRole("combobox"), ELIGIBLE_LEAD.id);
    expect(keep.getByRole("combobox")).toHaveFocus();
    vi.unstubAllGlobals();
    view.rerender(<StageAssignmentEditor projectId="product-1" projectName="Example" leads={[]} />);
    expect(screen.getByRole("combobox", { hidden: true })).toHaveDisplayValue("Petrov A.");
    expect(keep.getByRole("combobox")).toHaveFocus();
    await userEvent.click(screen.getByRole("button", { name: "Done" }));
    await waitFor(() => {
      expect(screen.queryByRole("button", { name: "Edit stages" })).toBeNull();
    });
    expect(screen.getByRole("checkbox")).toBeChecked();
    expect(saveMutate).toHaveBeenCalledExactlyOnceWith({
      projectId: "product-1",
      stageId: "design",
      expectedUserId: "u-retained",
      userId: "u-eligible",
    });
  });

  it("discards an Escape-closed phone choice and returns focus to the Edit stages button", async () => {
    showOnPhone();
    const saveMutate = vi.fn();
    const deleteMutate = vi.fn();
    mockHooks({ assignments: [], filteredLeads: [ELIGIBLE_LEAD], saveMutate, deleteMutate });
    const user = userEvent.setup();
    render(<StageAssignmentEditor projectId="product-1" projectName="Example" leads={[]} />);
    const trigger = screen.getByRole("button", { name: "Edit stages" });
    trigger.focus();
    await user.keyboard("{Enter}");
    const sheet = within(screen.getByRole("dialog", { name: "Stages" }));
    await user.click(sheet.getByRole("checkbox", { name: "Design" }));
    await user.selectOptions(sheet.getByRole("combobox"), ELIGIBLE_LEAD.id);
    expect(sheet.getByRole("combobox")).toHaveValue(ELIGIBLE_LEAD.id);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    await waitFor(() => {
      expect(trigger).toHaveFocus();
    });
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(screen.getByText("No stages needed")).toBeVisible();
    await user.keyboard("{Enter}");
    const again = within(screen.getByRole("dialog", { name: "Stages" }));
    expect(again.getByRole("checkbox", { name: "Design" })).not.toBeChecked();
    expect(again.queryByRole("combobox")).toBeNull();
    expect(saveMutate).toHaveBeenCalledTimes(0);
    expect(deleteMutate).toHaveBeenCalledTimes(0);
  });

  it("shows the shared loading skeleton with a busy status", () => {
    const refetch = vi.fn();
    vi.mocked(useStageAssignmentData).mockReturnValue({
      stages: [],
      assignments: [],
      filteredLeads: [],
      isLoading: true,
      isError: false,
      stale: null,
      refetch,
    });
    vi.mocked(useStageAssignmentMutations).mockReturnValue({
      saveMut: { isPending: false, mutate: vi.fn() },
      deleteMut: { isPending: false, mutate: vi.fn() },
    } as unknown as ReturnType<typeof useStageAssignmentMutations>);

    render(
      <StageAssignmentEditor projectId="product-1" projectName="Reference product" leads={[]} />,
    );

    expect(
      screen.getByRole("status", {
        name: "Loading stage assignments for Reference product",
      }),
    ).toHaveAttribute("aria-busy", "true");
  });

  it("shows the shared error block and retries the stage reads", async () => {
    const refetch = vi.fn();
    vi.mocked(useStageAssignmentData).mockReturnValue({
      stages: [],
      assignments: [],
      filteredLeads: [],
      isLoading: false,
      isError: true,
      stale: null,
      refetch,
    });
    vi.mocked(useStageAssignmentMutations).mockReturnValue({
      saveMut: { isPending: false, mutate: vi.fn() },
      deleteMut: { isPending: false, mutate: vi.fn() },
    } as unknown as ReturnType<typeof useStageAssignmentMutations>);

    render(
      <StageAssignmentEditor projectId="product-1" projectName="Reference product" leads={[]} />,
    );

    expect(screen.getByRole("alert")).toHaveTextContent("Failed to load stage data.");
    await userEvent.setup().click(screen.getByRole("button", { name: "Retry" }));
    expect(refetch).toHaveBeenCalledOnce();
  });

  it("keeps loaded stages with a stale notice on a failed refresh and retries from it", () => {
    const refetch = vi.fn();
    vi.mocked(useStageAssignmentData).mockReturnValue({
      stages: [{ id: "design", name: "Design", sortOrder: 1 }],
      assignments: [],
      filteredLeads: [],
      isLoading: false,
      isError: false,
      stale: { updatedAt: Date.parse("2026-09-04T10:30:00Z"), retrying: false },
      refetch,
    });
    vi.mocked(useStageAssignmentMutations).mockReturnValue({
      saveMut: { isPending: false, mutate: vi.fn() },
      deleteMut: { isPending: false, mutate: vi.fn() },
    } as unknown as ReturnType<typeof useStageAssignmentMutations>);

    render(
      <StageAssignmentEditor projectId="product-1" projectName="Reference product" leads={[]} />,
    );

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByRole("combobox")).toBeInTheDocument();
    const notice = screen.getByTestId("stale-data-notice");
    expect(within(notice).getByRole("status")).toHaveTextContent(/\d{1,2}:\d{2}/u);
    fireEvent.click(within(notice).getByRole("button", { name: "Retry" }));
    expect(refetch).toHaveBeenCalledOnce();
  });

  it("keeps the selectors in place and disabled until the matching checkbox is checked", () => {
    vi.mocked(useStageAssignmentData).mockReturnValue({
      stages: [
        { id: "design", name: "Design", sortOrder: 1 },
        { id: "support", name: "Support", sortOrder: 2 },
      ],
      assignments: [],
      filteredLeads: [],
      isLoading: false,
      isError: false,
      stale: null,
      refetch: vi.fn(),
    });
    vi.mocked(useStageAssignmentMutations).mockReturnValue({
      saveMut: { isPending: false, mutate: vi.fn() },
      deleteMut: { isPending: false, mutate: vi.fn() },
    } as unknown as ReturnType<typeof useStageAssignmentMutations>);

    render(
      <StageAssignmentEditor projectId="product-1" projectName="Reference product" leads={[]} />,
    );

    for (const name of ["Design", "Support"]) {
      const label = screen.getByText(name).closest("label");
      expect(label).toHaveClass("text-[var(--color-foreground)]");
      expect(label).not.toHaveAttribute("style");
      expect(screen.getByRole("checkbox", { name })).not.toBeChecked();
    }

    expect(screen.getAllByRole("combobox")).toHaveLength(2);
    for (const stageSelect of screen.getAllByRole("combobox")) {
      expect(stageSelect).toBeDisabled();
      expect(stageSelect).toHaveDisplayValue("Not needed");
      expect(stageSelect).toHaveAttribute("data-interaction-effect", "mutation-required");
    }
    expect(document.querySelector('[aria-busy="true"]')).toBeNull();
  });

  it("keeps a non-eligible current assignee visible as a disabled option", () => {
    const saveMutate = vi.fn();
    const deleteMutate = vi.fn();
    const assignment = { ...RETAINED_ASSIGNMENT };
    const filteredLeads = [{ ...ELIGIBLE_LEAD }];
    const leadsBefore = structuredClone(filteredLeads);
    const assignmentBefore = structuredClone(assignment);
    mockHooks({
      assignments: [assignment],
      filteredLeads,
      saveMutate,
      deleteMutate,
    });

    render(
      <StageAssignmentEditor projectId="product-1" projectName="Reference product" leads={[]} />,
    );

    const select = screen.getByRole("combobox", {
      name: "Assign Design stage for Reference product",
    });
    expect(select).toHaveValue("u-retained");
    expect(within(select).getAllByRole("option")).toHaveLength(2);
    const retained = within(select).getByRole("option", {
      name: "Smith J.M.",
    });
    expect(retained).toHaveValue("u-retained");
    expect(retained).toBeDisabled();
    expect(saveMutate).not.toHaveBeenCalled();
    expect(deleteMutate).not.toHaveBeenCalled();
    expect(filteredLeads).toEqual(leadsBefore);
    expect(assignment).toEqual(assignmentBefore);
  });

  it("applies an eligible replacement and an explicit clear over a retained assignee", () => {
    const saveMutate = vi.fn();
    const deleteMutate = vi.fn();
    mockHooks({
      assignments: [RETAINED_ASSIGNMENT],
      filteredLeads: [ELIGIBLE_LEAD],
      saveMutate,
      deleteMutate,
    });

    render(
      <StageAssignmentEditor projectId="product-1" projectName="Reference product" leads={[]} />,
    );

    const select = screen.getByRole("combobox", {
      name: "Assign Design stage for Reference product",
    });
    fireEvent.change(select, { target: { value: "u-eligible" } });
    expect(saveMutate).toHaveBeenCalledWith({
      userId: "u-eligible",
      stageId: "design",
      projectId: "product-1",
      expectedUserId: "u-retained",
    });
    fireEvent.click(screen.getByRole("checkbox", { name: "Design" }));
    expect(deleteMutate).toHaveBeenCalledWith({ id: "a-1", expectedUserId: "u-retained" });
  });

  it("adds no extra option when the current assignee is an eligible lead", () => {
    mockHooks({
      assignments: [{ ...RETAINED_ASSIGNMENT, userId: "u-eligible" }],
      filteredLeads: [ELIGIBLE_LEAD],
    });

    render(
      <StageAssignmentEditor projectId="product-1" projectName="Reference product" leads={[]} />,
    );

    const select = screen.getByRole("combobox", {
      name: "Assign Design stage for Reference product",
    });
    expect(select).toHaveValue("u-eligible");
    const options = within(select).getAllByRole("option");
    expect(options).toHaveLength(1);
    for (const option of options) {
      expect(option).not.toBeDisabled();
    }
  });
});
