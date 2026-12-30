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
