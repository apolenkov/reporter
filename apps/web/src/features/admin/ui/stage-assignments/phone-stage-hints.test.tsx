import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import { mockLead } from "../jobs-tab/products-tab.fixtures";
import { PhoneStages } from "./phone-stages";
import type { ChoiceProps } from "./stage-choice";
import type { SaveEdit } from "./use-phone-edits";

function stageRow(label: string, leads: ChoiceProps["leads"] = []): ChoiceProps {
  return {
    choice: { id: label, label, checked: false, assignment: undefined },
    projectName: "Atlas",
    leads,
    disabled: false,
    hintId: label,
    onCheck: vi.fn(),
    onSelect: vi.fn(),
  };
}

function Panel({ rows, save }: { readonly rows: readonly ChoiceProps[]; readonly save: SaveEdit }) {
  const [open, setOpen] = useState(false);
  return (
    <PhoneStages
      open={open}
      setOpen={setOpen}
      save={save}
      rows={rows}
      names={[]}
      projectName="Atlas"
      busy={false}
      refusal={null}
    />
  );
}

function assigned(row: ChoiceProps, userId: string): ChoiceProps {
  const assignment = {
    id: "slot",
    stageId: row.choice.id,
    stageName: row.choice.label,
    projectId: "atlas",
    userName: "Team",
    userId,
  };
  return { ...row, choice: { ...row.choice, checked: true, assignment } };
}

describe("PhoneStages hints", () => {
  it("describes the second missing pick and updates both descriptions as stages change", async () => {
    const user = userEvent.setup();
    const save = vi.fn<SaveEdit>();
    render(<Panel rows={[stageRow("Build"), stageRow("Test")]} save={save} />);
    await user.click(screen.getByRole("button", { name: "Edit stages" }));
    const test = screen.getByRole("checkbox", { name: "Test" });
    await user.click(test);
    expect(screen.getByRole("combobox")).toHaveAccessibleDescription("Choose a reporter for Test");
    await user.click(screen.getByRole("checkbox", { name: "Build" }));
    for (const picker of screen.getAllByRole("combobox")) {
      expect(picker).toHaveAccessibleDescription("Choose a reporter for Build, Test");
    }
    await user.click(test);
    expect(screen.getByRole("combobox")).toHaveAccessibleDescription("Choose a reporter for Build");
    expect(save).not.toHaveBeenCalled();
  });

  it.each([false, true])("discards an added stage on undo, selected reporter=%s", async (pick) => {
    const user = userEvent.setup();
    const save = vi.fn<SaveEdit>().mockResolvedValue(undefined);
    const row = stageRow("Build", [mockLead]);
    render(<Panel rows={[row]} save={save} />);
    await user.click(screen.getByRole("button", { name: "Edit stages" }));
    const checkbox = screen.getByRole("checkbox", { name: "Build" });
    await user.click(checkbox);
    if (pick) await user.selectOptions(screen.getByRole("combobox"), mockLead.id);
    await user.click(checkbox);
    await user.click(screen.getByRole("button", { name: "Done" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(save).not.toHaveBeenCalled();
  });

  it("reveals a new assignment when an added stage is undone across refresh", async () => {
    const user = userEvent.setup();
    const save = vi.fn<SaveEdit>().mockResolvedValue(undefined);
    const row = stageRow("Build", [mockLead]);
    const { rerender } = render(<Panel rows={[row]} save={save} />);
    await user.click(screen.getByRole("button", { name: "Edit stages" }));
    const checkbox = screen.getByRole("checkbox", { name: "Build" });
    await user.click(checkbox);
    await user.selectOptions(screen.getByRole("combobox"), mockLead.id);
    rerender(<Panel rows={[assigned(row, "replacement")]} save={save} />);
    await user.click(checkbox);
    expect(checkbox).toBeChecked();
    expect(screen.getByRole("combobox")).toHaveValue("replacement");
    await user.click(screen.getByRole("button", { name: "Done" }));
    expect(save).not.toHaveBeenCalled();
  });

  it("preserves a real removal of a previously required draft with no assignee", async () => {
    const user = userEvent.setup();
    const save = vi.fn<SaveEdit>().mockResolvedValue(undefined);
    const row = stageRow("Build", [mockLead]);
    const original = { ...row.choice, checked: true };
    render(<Panel rows={[{ ...row, choice: original }]} save={save} />);
    await user.click(screen.getByRole("button", { name: "Edit stages" }));
    await user.click(screen.getByRole("checkbox", { name: "Build" }));
    await user.click(screen.getByRole("button", { name: "Done" }));
    expect(save).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ original, checked: false }),
    );
  });

  it.each([false, true])(
    "follows a refreshed assignment, refresh before undo=%s",
    async (before) => {
      const user = userEvent.setup();
      const save = vi.fn<SaveEdit>().mockResolvedValue(undefined);
      const row = stageRow("Build", [mockLead]);
      const { rerender } = render(<Panel rows={[assigned(row, mockLead.id)]} save={save} />);
      await user.click(screen.getByRole("button", { name: "Edit stages" }));
      const checkbox = screen.getByRole("checkbox", { name: "Build" });
      await user.click(checkbox);
      expect(screen.queryByRole("combobox")).toBeNull();
      if (before) rerender(<Panel rows={[assigned(row, "replacement")]} save={save} />);
      await user.click(checkbox);
      if (!before) {
        expect(screen.getByRole("combobox")).toHaveValue(mockLead.id);
        rerender(<Panel rows={[assigned(row, "replacement")]} save={save} />);
      }
      expect(screen.getByRole("combobox")).toHaveValue("replacement");
      await user.click(screen.getByRole("button", { name: "Done" }));
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(save).not.toHaveBeenCalled();
    },
  );

  it.each([false, true])(
    "undoes removal of a required draft without a reporter, refresh before undo=%s",
    async (before) => {
      const user = userEvent.setup();
      const save = vi.fn<SaveEdit>().mockResolvedValue(undefined);
      const row = stageRow("Build", [mockLead]);
      const required = { ...row, choice: { ...row.choice, checked: true } };
      const { rerender } = render(<Panel rows={[required]} save={save} />);
      await user.click(screen.getByRole("button", { name: "Edit stages" }));
      const checkbox = screen.getByRole("checkbox", { name: "Build" });
      await user.click(checkbox);
      if (before) rerender(<Panel rows={[assigned(row, mockLead.id)]} save={save} />);
      await user.click(checkbox);
      if (!before) rerender(<Panel rows={[assigned(row, mockLead.id)]} save={save} />);
      expect(screen.getByRole("combobox")).toHaveValue(mockLead.id);
      await user.click(screen.getByRole("button", { name: "Done" }));
      expect(save).not.toHaveBeenCalled();
    },
  );

  it("keeps a new pick when toggling a required draft off and back on", async () => {
    const user = userEvent.setup();
    const save = vi.fn<SaveEdit>().mockResolvedValue(undefined);
    const row = stageRow("Build", [mockLead]);
    const original = { ...row.choice, checked: true };
    render(<Panel rows={[{ ...row, choice: original }]} save={save} />);
    await user.click(screen.getByRole("button", { name: "Edit stages" }));
    await user.selectOptions(screen.getByRole("combobox"), mockLead.id);
    const checkbox = screen.getByRole("checkbox", { name: "Build" });
    await user.click(checkbox);
    await user.click(checkbox);
    expect(screen.getByRole("combobox")).toHaveValue(mockLead.id);
    await user.click(screen.getByRole("button", { name: "Done" }));
    expect(save).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ original, checked: true, userId: mockLead.id }),
    );
  });

  it("clears an unavailable draft pick before Done sends it to the editor", async () => {
    const user = userEvent.setup();
    const save = vi.fn<SaveEdit>().mockResolvedValue(undefined);
    const { rerender } = render(<Panel rows={[stageRow("Build", [mockLead])]} save={save} />);
    await user.click(screen.getByRole("button", { name: "Edit stages" }));
    await user.click(screen.getByRole("checkbox", { name: "Build" }));
    await user.selectOptions(screen.getByRole("combobox"), mockLead.id);
    expect(screen.getByRole("combobox")).toHaveValue(mockLead.id);
    rerender(<Panel rows={[stageRow("Build")]} save={save} />);
    const picker = screen.getByRole("combobox");
    expect(picker).toHaveValue("");
    expect(picker).toHaveAccessibleDescription("Choose a reporter for Build");
    await user.click(screen.getByRole("button", { name: "Done" }));
    expect(save).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ checked: true, userId: "" }),
    );
  });
});
