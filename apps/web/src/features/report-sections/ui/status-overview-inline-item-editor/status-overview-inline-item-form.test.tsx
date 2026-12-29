import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import type { ItemComposerProps } from "../../model/contextual-entry-contract";
import { firstInvalidControl } from "../item-card-status-icons/item-edit-dialog-helpers";
import { StatusOverviewInlineItemForm } from "./status-overview-inline-item-form";
import { InlineRecordTextField } from "./status-overview-inline-item-text-field";

function props(): ItemComposerProps {
  return {
    target: {
      kind: "item",
      parent: { kind: "product", id: "p", name: "Atlas" },
      week: "next",
    },
    value: {
      text: "Draft",
      nextStepText: "Next",
      stageNames: ["Build"],
      status: "planned",
      pausedReason: "",
    },
    view: {
      eligibleStages: ["Build", "Test"],
      authorName: "Alex",
      errors: {},
      message: null,
      pending: false,
      dirty: true,
      canSubmit: true,
    },
    onChange: vi.fn(),
    onSubmit: vi.fn(),
    onCancel: vi.fn(),
  };
}

describe("StatusOverviewInlineItemForm", () => {
  it("shows minimal fields first and retains advanced values through Details toggles", async () => {
    const user = userEvent.setup();
    const p = props();
    function ControlledForm() {
      const [value, setValue] = useState(p.value);
      return <StatusOverviewInlineItemForm {...p} value={value} onChange={setValue} />;
    }
    render(<ControlledForm />);
    expect(screen.getByText(/Progress: Planned/)).toBeInTheDocument();
    expect(screen.getByLabelText("Build")).toBeChecked();
    expect(screen.queryByLabelText("Next step")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Progress")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Details" }));
    expect(screen.getByLabelText("Next step")).toHaveValue("Next");
    await user.selectOptions(screen.getByLabelText("Progress"), "in_progress");
    await user.click(screen.getByRole("button", { name: "Details" }));
    expect(screen.getByText(/Progress: In progress/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Details" }));
    expect(screen.getByLabelText("Next step")).toHaveValue("Next");
    expect(screen.getByLabelText("Progress")).toHaveValue("in_progress");
  });
  it("reveals advanced errors arriving after the form is mounted", () => {
    const p = props();
    const { rerender } = render(<StatusOverviewInlineItemForm {...p} />);
    expect(screen.queryByLabelText("Next step")).not.toBeInTheDocument();
    rerender(
      <StatusOverviewInlineItemForm
        {...p}
        view={{
          ...p.view,
          errors: {
            nextStepText: "Fix next step",
            status: "Invalid for next week",
          },
        }}
      />,
    );
    expect(screen.getByLabelText("Next step")).toHaveAccessibleDescription("Fix next step");
    expect(screen.getByLabelText("Progress")).toHaveAccessibleDescription("Invalid for next week");
    expect(screen.getByRole("button", { name: "Details" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
  });
  it("lets a user remove an obsolete stage and select an eligible replacement", async () => {
    const user = userEvent.setup();
    const p = props();
    function ControlledForm({ stages }: { readonly stages: string[] }) {
      const [value, setValue] = useState(p.value);
      return (
        <StatusOverviewInlineItemForm
          {...p}
          value={value}
          onChange={setValue}
          view={{
            ...p.view,
            eligibleStages: stages,
            errors: { stageNames: "Choose an eligible stage" },
          }}
        />
      );
    }
    const { rerender } = render(<ControlledForm stages={["Build", "Test"]} />);
    expect(screen.getByLabelText("Build")).toBeChecked();
    rerender(<ControlledForm stages={[]} />);
    const group = screen.getByRole("group", { name: "Stages (required)" });
    expect(group).toHaveAccessibleDescription(
      "No eligible stages available. Choose an eligible stage",
    );
    firstInvalidControl({ stageNames: "Choose an eligible stage" }, group.closest("form"))?.focus();
    expect(group).toHaveFocus();
    expect(screen.getByText(/Unavailable stage: Build/)).toBeInTheDocument();
    await user.tab();
    expect(screen.getByRole("button", { name: "Remove unavailable stage Build" })).toHaveFocus();
    await user.keyboard("{Enter}");
    rerender(<ControlledForm stages={["Test"]} />);
    await user.click(screen.getByLabelText("Test"));
    expect(screen.getByLabelText("Test")).toBeChecked();
    expect(screen.getByLabelText("Description")).toHaveValue("Draft");
  });
  it("keeps newer edits usable while a save is pending without submitting twice", async () => {
    const user = userEvent.setup();
    const p = props();
    function ControlledForm() {
      const [value, setValue] = useState(p.value);
      return (
        <StatusOverviewInlineItemForm
          {...p}
          value={value}
          onChange={setValue}
          view={{ ...p.view, pending: true }}
        />
      );
    }
    render(<ControlledForm />);
    await user.type(screen.getByLabelText("Description"), " newer");
    await user.click(screen.getByRole("button", { name: "Details" }));
    await user.type(screen.getByLabelText("Next step"), " later");
    await user.selectOptions(screen.getByLabelText("Progress"), "paused");
    await user.type(screen.getByLabelText("Pause reason"), "Waiting");
    await user.click(screen.getByLabelText("Test"));
    expect(screen.getByLabelText("Description")).toHaveValue("Draft newer");
    expect(screen.getByLabelText("Next step")).toHaveValue("Next later");
    expect(screen.getByLabelText("Pause reason")).toHaveValue("Waiting");
    expect(screen.getByLabelText("Test")).toBeChecked();
    expect(screen.getByRole("status")).toHaveTextContent("Saving");
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Save and add another" })).toBeDisabled();
    await user.keyboard("{Control>}{Shift>}{Enter}{/Shift}{/Control}");
    expect(p.onSubmit).not.toHaveBeenCalled();
  });
  it("shows context and controlled progress, and emits edits and stages", () => {
    const p = props();
    render(<StatusOverviewInlineItemForm {...p} />);
    expect(screen.getByText(/Atlas/)).toBeInTheDocument();
    expect(screen.getByText(/Next week/)).toBeInTheDocument();
    expect(screen.getByText(/Alex/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Details" }));
    expect(screen.getByLabelText("Progress")).toHaveValue("planned");
    fireEvent.change(screen.getByLabelText("Progress"), {
      target: { value: "in_progress" },
    });
    expect(p.onChange).toHaveBeenCalledWith({
      ...p.value,
      status: "in_progress",
    });
    fireEvent.click(screen.getByLabelText("Test"));
    expect(p.onChange).toHaveBeenCalledWith({
      ...p.value,
      stageNames: ["Build", "Test"],
    });
  });
  it("distinguishes Current product from Next activity context and labels", () => {
    const p = props();
    const { rerender } = render(
      <StatusOverviewInlineItemForm {...p} target={{ ...p.target, week: "current" }} />,
    );
    expect(
      screen.getByRole("form", { name: "Add item for Atlas, current week" }),
    ).toHaveTextContent("Product: Atlas · Current week · Responsible: Alex");
    fireEvent.click(screen.getByRole("button", { name: "Details" }));
    expect(screen.getByRole("option", { name: "Not started" })).toHaveValue("planned");
    expect(screen.getByRole("group", { name: "Stages (required)" })).toBeInTheDocument();
    rerender(
      <StatusOverviewInlineItemForm
        {...p}
        target={{
          ...p.target,
          parent: { kind: "activity", id: "a", name: "Support" },
        }}
      />,
    );
    expect(screen.getByRole("form", { name: "Add item for Support, next week" })).toHaveTextContent(
      "Activity: Support · Next week · Responsible: Alex",
    );
    expect(screen.getByRole("option", { name: "Planned" })).toHaveValue("planned");
    expect(screen.queryByRole("group", { name: "Stages (required)" })).not.toBeInTheDocument();
  });
  it("exposes validation errors on the related fields and prevents invalid submission", () => {
    const p = props();
    render(
      <StatusOverviewInlineItemForm
        {...p}
        value={{
          ...p.value,
          text: "",
          status: "paused",
          pausedReason: "",
          stageNames: [],
        }}
        view={{
          ...p.view,
          canSubmit: false,
          errors: {
            text: "Enter a description",
            pausedReason: "Explain the pause",
            stageNames: "Choose a stage",
          },
        }}
      />,
    );
    expect(screen.getByLabelText("Description")).toBeRequired();
    expect(screen.getByLabelText("Description")).toHaveAccessibleDescription("Enter a description");
    expect(screen.getByLabelText("Pause reason")).toBeRequired();
    expect(screen.getByLabelText("Pause reason")).toHaveAccessibleDescription("Explain the pause");
    expect(screen.getByRole("group", { name: "Stages (required)" })).toHaveAccessibleDescription(
      "Choose a stage",
    );
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    fireEvent.keyDown(screen.getByLabelText("Description"), {
      key: "Enter",
      ctrlKey: true,
      shiftKey: true,
    });
    expect(p.onSubmit).not.toHaveBeenCalled();
  });
  it("supports keyboard focus and both platform save-and-add shortcuts", async () => {
    const user = userEvent.setup();
    const p = props();
    render(<StatusOverviewInlineItemForm {...p} />);
    expect(screen.getByLabelText("Description")).toHaveFocus();
    await user.tab();
    expect(screen.getByLabelText("Build")).toHaveFocus();
    await user.keyboard(" ");
    expect(p.onChange).toHaveBeenCalledWith({ ...p.value, stageNames: [] });
    await user.keyboard("{Control>}{Shift>}{Enter}{/Shift}{/Control}");
    await user.keyboard("{Meta>}{Shift>}{Enter}{/Shift}{/Meta}");
    expect(p.onSubmit).toHaveBeenCalledTimes(2);
    expect(p.onSubmit).toHaveBeenNthCalledWith(1, "save-and-add-another");
    expect(p.onSubmit).toHaveBeenNthCalledWith(2, "save-and-add-another");
  });
  it("submits the requested mode and supports the shortcut", () => {
    const p = props();
    render(<StatusOverviewInlineItemForm {...p} />);
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    fireEvent.keyDown(screen.getByLabelText("Description"), {
      key: "Enter",
      ctrlKey: true,
      shiftKey: true,
    });
    expect(p.onSubmit).toHaveBeenNthCalledWith(1, "save");
    expect(p.onSubmit).toHaveBeenNthCalledWith(2, "save-and-add-another");
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(p.onCancel).toHaveBeenCalledOnce();
  });
  it("announces errors and preserves input while pending", () => {
    const p = props();
    render(
      <StatusOverviewInlineItemForm
        {...p}
        view={{
          ...p.view,
          errors: { text: "Required" },
          message: "Save failed",
          pending: true,
        }}
      />,
    );
    expect(screen.getByLabelText("Description")).toHaveValue("Draft");
    expect(screen.getByLabelText("Description")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByText("Required")).toBeInTheDocument();
    expect(screen.getByText("Save failed")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    fireEvent.keyDown(screen.getByLabelText("Description"), {
      key: "Enter",
      metaKey: true,
      shiftKey: true,
    });
    expect(p.onSubmit).not.toHaveBeenCalled();
  });
  it("hears the save-and-add shortcut from every control of the form", () => {
    const p = props();
    render(
      <StatusOverviewInlineItemForm
        {...p}
        value={{ ...p.value, status: "paused", stageNames: ["Build", "Gone"] }}
      />,
    );
    const controls = screen
      .getByRole("form")
      .querySelectorAll<HTMLElement>("button, input, select, textarea");
    expect(controls.length).toBeGreaterThan(9);
    for (const control of controls) {
      fireEvent.keyDown(control, { key: "Enter", ctrlKey: true, shiftKey: true });
    }
    expect(p.onSubmit).toHaveBeenCalledTimes(controls.length);
  });
});

// The same field is rendered by the risk and decision composers; here the real
// InlineRecordTextField is mounted alone, without substituting any component.
describe("InlineRecordTextField required marker", () => {
  const modes = [
    { name: "compact", compact: true },
    { name: "full", compact: false },
  ] as const;

  for (const mode of modes) {
    it(`keeps the ${mode.name}-mode required textbox named without the asterisk and required`, () => {
      const { container } = render(
        <InlineRecordTextField
          id="record-form"
          name="text"
          label="Risk"
          required
          compact={mode.compact}
          value="Blocked on access"
          pending={false}
          onTextChange={vi.fn()}
        />,
      );
      const textbox = screen.getByRole("textbox", { name: "Risk" });
      expect(textbox).toHaveAccessibleName("Risk");
      expect(screen.queryByRole("textbox", { name: "Risk *" })).not.toBeInTheDocument();
      expect(textbox).toBeRequired();
      const star = container.querySelector('span[aria-hidden="true"]');
      expect(star).not.toBeNull();
      expect(star).toHaveTextContent("*");
      expect(container.querySelector("label")).toHaveTextContent("Risk *");
    });

    it(`leaves the ${mode.name}-mode optional textbox without the asterisk and not required`, () => {
      const { container } = render(
        <InlineRecordTextField
          id="record-form"
          name="impact"
          label="Impact"
          required={false}
          compact={mode.compact}
          value=""
          pending={false}
          onTextChange={vi.fn()}
        />,
      );
      const textbox = screen.getByRole("textbox", { name: "Impact" });
      expect(textbox).not.toBeRequired();
      expect(container.querySelector('span[aria-hidden="true"]')).toBeNull();
      expect(container).not.toHaveTextContent("*");
    });
  }
});
