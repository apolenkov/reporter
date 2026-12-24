import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";

import {
  EditorAvailabilityNotice,
  OverviewRefreshWarning,
} from "./lead-editor-availability-notice";

it("distinguishes pending editing controls from an unavailable section", () => {
  const { rerender } = render(
    <EditorAvailabilityNotice editor={{ status: "loading", mode: "overview" }} />,
  );

  expect(screen.getByRole("status")).toHaveTextContent("Loading editing controls");
  expect(screen.getByRole("status")).not.toHaveTextContent("not editable");

  rerender(<EditorAvailabilityNotice editor={{ status: "unavailable", isActiveReport: true }} />);

  expect(screen.getByRole("status")).toHaveTextContent("This report section is not editable");
});

it("offers to retry failed editing controls and says that a retry is running", () => {
  const retry = vi.fn();
  const { rerender } = render(
    <EditorAvailabilityNotice editor={{ status: "error", isRetrying: false, retry }} />,
  );

  expect(screen.getByRole("alert")).toHaveTextContent("Editing is temporarily unavailable");
  fireEvent.click(screen.getByRole("button", { name: "Retry editing" }));
  expect(retry).toHaveBeenCalledOnce();

  rerender(<EditorAvailabilityNotice editor={{ status: "error", isRetrying: true, retry }} />);
  expect(screen.getByRole("button", { name: "Retrying editing…" })).toHaveAttribute(
    "aria-busy",
    "true",
  );
});

it("offers to reload an overview that could not refresh", () => {
  const onRetry = vi.fn();
  render(<OverviewRefreshWarning failed onRetry={onRetry} />);

  expect(screen.getByRole("alert")).toHaveTextContent("Overview could not refresh");
  fireEvent.click(screen.getByRole("button", { name: "Retry overview" }));
  expect(onRetry).toHaveBeenCalledOnce();
});
