import { act, render, renderHook, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { StageAssignment } from "@weeklyreport/shared";
import { useState } from "react";
import { describe, expect, test, vi } from "vitest";

import { PhoneStages } from "./phone-stages";
import { type ChoiceProps } from "./stage-choice";
import { type SaveEdit, usePhoneEdits } from "./use-phone-edits";

const assignment: StageAssignment = {
  id: "assignment-1",
  stageId: "stage-design",
  stageName: "Design",
  projectId: "project-1",
  userId: "lead-1",
  userName: "Test Lead",
};

const choice = {
  id: "stage-design",
  label: "Design",
  checked: true,
  assignment,
};

function buildRow(): ChoiceProps {
  return {
    choice,
    projectName: "Synthetic project",
    leads: [],
    disabled: false,
    hintId: "stage-design-hint",
    onCheck: vi.fn(),
    onSelect: vi.fn(),
  };
}

function Panel({ save }: { readonly save: SaveEdit }) {
  const [open, setOpen] = useState(false);
  return (
    <PhoneStages
      open={open}
      setOpen={setOpen}
      save={save}
      rows={[buildRow()]}
      names={[]}
      projectName="Synthetic project"
      busy={false}
      refusal={null}
    />
  );
}

describe("PhoneStages keeps the stage while the save is pending", () => {
  test("Escape does not close the dialog until the single save finishes and focus waits on the title", async () => {
    const user = userEvent.setup();
    const gate = Promise.withResolvers<undefined>();
    const save = vi.fn<SaveEdit>(() => gate.promise);

    render(<Panel save={save} />);

    const editButton = screen.getByRole("button", { name: "Edit stages" });
    await user.click(editButton);
    const dialog = await screen.findByRole("dialog", { name: "Stages" });
    const title = within(dialog).getByRole("heading", { name: "Stages" });
    const checkbox = within(dialog).getByRole("checkbox", { name: "Design" });
    await waitFor(() => {
      expect(checkbox).toHaveFocus();
    });
    expect(checkbox).toBeEnabled();
    expect(checkbox).toBeChecked();
    await user.click(checkbox);
    const doneButton = within(dialog).getByRole("button", { name: "Done" });
    expect(doneButton).toBeEnabled();
    await user.click(doneButton);
    expect(save).toHaveBeenCalledExactlyOnceWith({
      checked: false,
      userId: "lead-1",
      conflict: false,
      original: choice,
    });
    expect(doneButton).toBeDisabled();
    expect(checkbox).toBeDisabled();
    expect(title).toHaveFocus();
    await user.keyboard("{Escape}");
    expect(dialog).toBeInTheDocument();
    expect(title).toHaveFocus();
    expect(dialog).toHaveAttribute("aria-busy", "true");
    expect(checkbox).not.toBeChecked();
    expect(save).toHaveBeenCalledOnce();

    await act(async () => {
      gate.resolve(undefined);
      await gate.promise;
    });
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(editButton).toHaveFocus();
    });
    expect(save).toHaveBeenCalledOnce();
  });
});

test.each([true, false])(
  "reverting a stage checked=%s releases the slot to refreshed data",
  async (checked) => {
    const save = vi.fn<SaveEdit>();
    const row = buildRow();
    const close = vi.fn();
    const initialProps: ChoiceProps = {
      ...row,
      choice: { ...choice, checked, assignment: checked ? assignment : undefined },
    };
    const { result, rerender } = renderHook(
      (field: ChoiceProps) => usePhoneEdits([field], save, close),
      { initialProps },
    );
    act(() => result.current.fields[0]?.onCheck(!checked));
    act(() => result.current.fields[0]?.onCheck(checked));
    const refreshed = { ...assignment, id: "new", userId: "lead-2" };
    rerender({ ...row, choice: { ...choice, assignment: refreshed } });
    expect(result.current.fields[0]?.choice).toMatchObject({ checked: true, selected: "lead-2" });
    act(() => {
      result.current.submit();
    });
    await waitFor(() => {
      expect(close).toHaveBeenCalledOnce();
    });
    expect(save).not.toHaveBeenCalled();
  },
);
