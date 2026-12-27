import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { Input, Select, Switch, Textarea } from "@weeklyreport/ui/components/ui/forms/controls";
import { Field } from "@weeklyreport/ui/components/ui/forms/field";
import { GrowingTextarea } from "@weeklyreport/ui/components/ui/growing-textarea";
import { type JSX, useState } from "react";
import { describe, expect, it, vi } from "vitest";

import { Form } from "./form";

function Sample({ onSave }: { readonly onSave: () => void }): JSX.Element {
  const [name, setName] = useState("");
  const [checked, setChecked] = useState(false);
  return (
    <Form
      onSubmit={() => {
        setChecked(true);
        if (name) onSave();
      }}
    >
      <Field label="Note" markOptional hint="Shown to everyone">
        <Textarea />
      </Field>
      <Field label="Name" required error={checked && !name ? "Fill in the name" : undefined}>
        <Input
          value={name}
          onChange={(event) => {
            setName(event.target.value);
          }}
        />
      </Field>
      <Button type="submit">Save</Button>
    </Form>
  );
}

describe("Form controls", () => {
  it("ends a placeholder or a chosen value that does not fit with an ellipsis", () => {
    render(
      <>
        <Input aria-label="Search" placeholder="Search published reports" />
        <Select aria-label="Status" />
      </>,
    );

    expect(screen.getByRole("textbox", { name: "Search" })).toHaveClass("text-ellipsis");
    expect(screen.getByRole("combobox", { name: "Status" })).toHaveClass("text-ellipsis");
  });
});

describe("Form with fields", () => {
  it("shows the error at the field and focuses it instead of saving", async () => {
    const onSave = vi.fn();
    render(<Sample onSave={onSave} />);
    const name = screen.getByRole("textbox", { name: "Name" });
    expect(name).toBeRequired();

    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(name).toHaveFocus();
    expect(name).toBeInvalid();
    expect(name).toHaveAccessibleDescription("Fill in the name");
    expect(onSave).not.toHaveBeenCalled();

    await userEvent.type(name, "Ada{Enter}");
    expect(name).not.toHaveAttribute("aria-invalid");
    expect(onSave).toHaveBeenCalledOnce();
  });

  it("links the hint and says which field is optional", () => {
    render(<Sample onSave={vi.fn()} />);
    expect(screen.getByRole("textbox", { name: "Note" })).toHaveAccessibleDescription(
      "Shown to everyone",
    );
    expect(screen.getByText("(optional)")).toBeInTheDocument();
  });

  it("gives phone fields 16px text and a 44px target", () => {
    render(
      <>
        <Input aria-label="Input" />
        <Select aria-label="Select" />
        <GrowingTextarea aria-label="Growing" />
        <Switch aria-label="Switch" />
      </>,
    );
    expect(screen.getByRole("textbox", { name: "Input" })).toHaveClass(
      "text-base",
      "min-h-(--touch-target-min)",
    );
    expect(screen.getByRole("combobox", { name: "Select" })).toHaveClass(
      "text-base",
      "min-h-(--touch-target-min)",
    );
    expect(screen.getByRole("textbox", { name: "Growing" })).toHaveClass(
      "text-base",
      "md:text-sm",
      "min-h-[var(--touch-target-min)]",
    );
    expect(screen.getByRole("switch")).toHaveClass("h-5", "before:-inset-y-3.5");
  });

  it("grows the note field to ten lines and then scrolls", () => {
    render(<GrowingTextarea aria-label="Growing" />);
    expect(screen.getByRole("textbox", { name: "Growing" })).toHaveClass(
      "field-sizing-content",
      "max-h-[10lh]",
      "resize-none",
    );
  });
});

describe("Button", () => {
  it("leaves a bare button to its caller's classes", () => {
    render(
      <Button variant="bare" className="w-full text-left">
        Row
      </Button>,
    );
    const row = screen.getByRole("button", { name: "Row" });
    expect(row).toHaveClass("cursor-pointer", "w-full", "text-left");
    expect(row).not.toHaveClass("btn-press");
    expect(row).not.toHaveClass("rounded-pill");
  });

  it("keeps focus and ignores clicks while busy", async () => {
    const onClick = vi.fn();
    const { rerender } = render(<Button onClick={onClick}>Save</Button>);
    const button = screen.getByRole("button", { name: "Save" });
    await userEvent.click(button);
    rerender(
      <Button busy onClick={onClick}>
        Save
      </Button>,
    );
    await userEvent.click(button);

    expect(onClick).toHaveBeenCalledOnce();
    expect(button).toHaveFocus();
    expect(button).toHaveAttribute("aria-busy", "true");
  });
});
