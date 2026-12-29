import { render, screen } from "@testing-library/react";
import type { StageAssignment } from "@weeklyreport/shared";
import { describe, expect, it, vi } from "vitest";

import { type ChoiceProps, PhoneStage, type StageChoice } from "./stage-choice";

const MISSING_LABEL = "Who reports?";
const TECHNICAL_LABEL = "Team-One";
const CURRENT_ASSIGNMENT_ID = "current-lead";

const currentAssignment: StageAssignment = {
  id: "current-assignment",
  userId: CURRENT_ASSIGNMENT_ID,
  stageId: "stage-dispatch",
  stageName: "Dispatch",
  projectId: "product",
  userName: TECHNICAL_LABEL,
};

function phoneProps(selected: string): ChoiceProps {
  const choice: StageChoice = {
    id: "stage-dispatch",
    label: "Dispatch",
    checked: true,
    selected,
    assignment: currentAssignment,
  };
  return {
    choice,
    projectName: "Jupiter",
    leads: [],
    disabled: false,
    hintId: "stage-dispatch-hint",
    onCheck: vi.fn(),
    onSelect: vi.fn(),
  };
}

describe("PhoneStage with no eligible replacements", () => {
  it.each(["", "former-lead"])(
    "never substitutes the current assignee for draft %j",
    (selected) => {
      const props = phoneProps(selected);
      render(<PhoneStage {...props} />);
      expect(screen.getByText(MISSING_LABEL, { selector: "span" })).toBeVisible();
      const picker = screen.getByRole("combobox");
      expect(picker).toHaveDisplayValue(MISSING_LABEL);
      expect(picker).toHaveAttribute("aria-describedby", props.hintId);
      expect(screen.getByRole("option", { name: MISSING_LABEL, selected: true })).toBeDisabled();
      expect(screen.getByRole("option", { name: TECHNICAL_LABEL, selected: false })).toBeDisabled();
      expect(props.onSelect).not.toHaveBeenCalled();
      const values = screen.getAllByRole("option").map((option) => option.getAttribute("value"));
      expect(new Set(values).size).toBe(values.length);
    },
  );

  it("retains an existing assignment outside the list without a missing-choice hint", () => {
    const props = phoneProps(CURRENT_ASSIGNMENT_ID);
    render(<PhoneStage {...props} />);
    expect(screen.getByText(TECHNICAL_LABEL, { selector: "span" })).toBeVisible();
    const picker = screen.getByRole("combobox");
    expect(picker).toHaveValue(CURRENT_ASSIGNMENT_ID);
    expect(picker).not.toHaveAttribute("aria-describedby");
    expect(screen.getByRole("option", { name: TECHNICAL_LABEL, selected: true })).toBeDisabled();
    expect(screen.queryByText(MISSING_LABEL)).toBeNull();
    expect(props.onSelect).not.toHaveBeenCalled();
  });
});
