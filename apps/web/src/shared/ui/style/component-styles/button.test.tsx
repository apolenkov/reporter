import { render, screen } from "@testing-library/react";
import { Button } from "@weeklyreport/ui/components/ui/button";
import type { ComponentProps } from "react";
import { describe, expect, it } from "vitest";

const unavailableProps: readonly [string, ComponentProps<typeof Button>][] = [
  ["a disabled attribute", { disabled: true }],
  ["aria-disabled", { "aria-disabled": true }],
];

describe("Button unavailable state", () => {
  it.each(unavailableProps)(
    "paints the neutral AA pair instead of a fade under %s",
    (_name, props) => {
      render(
        <Button {...props} variant="default">
          Submit
        </Button>,
      );
      const button = screen.getByRole("button", { name: "Submit" });

      expect(button).toHaveClass(
        "disabled:bg-disabled",
        "disabled:text-disabled-foreground",
        "aria-disabled:bg-disabled",
        "aria-disabled:text-disabled-foreground",
        "aria-disabled:hover:bg-disabled",
        "aria-disabled:hover:text-disabled-foreground",
      );
      // The green fill stays at full opacity only because the neutral fill replaced it.
      expect(button.className).not.toContain("opacity");
    },
  );

  it("keeps the caller's surface fading on a bare button", () => {
    render(
      <Button variant="bare" disabled>
        Row
      </Button>,
    );
    const button = screen.getByRole("button", { name: "Row" });

    expect(button).toHaveClass(
      "disabled:opacity-(--opacity-disabled)",
      "aria-disabled:opacity-(--opacity-disabled)",
    );
    expect(button).not.toHaveClass("disabled:bg-disabled");
  });

  it("lets a caller who styles the disabled state override the neutral fill", () => {
    render(
      <Button disabled className="disabled:bg-surface-muted">
        Row
      </Button>,
    );
    const button = screen.getByRole("button", { name: "Row" });

    expect(button).toHaveClass("disabled:bg-surface-muted");
    // A class token, not a substring: the `disabled:` override evicts the
    // neutral fill token but never the sibling `aria-disabled:bg-disabled`,
    // which the first case pins, and a substring would match inside it.
    expect(button).not.toHaveClass("disabled:bg-disabled");
  });
});
