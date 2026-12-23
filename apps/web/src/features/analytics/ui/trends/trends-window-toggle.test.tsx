import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { TrendsWindowToggle } from "./trends-window-toggle";

describe("TrendsWindowToggle", () => {
  it("marks the selected range and reports a change", () => {
    const onChange = vi.fn();
    const { rerender } = render(<TrendsWindowToggle value="weeks" onChange={onChange} />);

    expect(screen.getByRole("group", { name: "Week range" })).toBeVisible();
    expect(screen.getByRole("group", { name: "Week range" })).toHaveAttribute(
      "data-print-hide",
      "true",
    );
    expect(screen.getByRole("button", { name: "12 weeks" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByRole("button", { name: "Year" })).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(screen.getByRole("button", { name: "Year" }));
    expect(onChange).toHaveBeenCalledWith("year");

    rerender(<TrendsWindowToggle value="year" onChange={onChange} />);
    expect(screen.getByRole("button", { name: "Year" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "12 weeks" }));
    expect(onChange).toHaveBeenLastCalledWith("weeks");
  });
});
