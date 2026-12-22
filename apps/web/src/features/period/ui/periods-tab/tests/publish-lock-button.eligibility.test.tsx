// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";

import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";

import { PublishLockButton } from "../publish-lock-button";

function control(
  props: {
    readonly canPublish?: boolean;
    readonly isPending?: boolean;
    readonly periodStatus?: "open" | "published";
  } = {},
) {
  return (
    <PublishLockButton
      pendingCount={0}
      totalLeads={6}
      periodStatus={props.periodStatus ?? "open"}
      onPublish={vi.fn()}
      onReopen={vi.fn()}
      canPublish={props.canPublish ?? true}
      isPending={props.isPending ?? false}
    />
  );
}

it("returns focus to the publish control when eligibility is lost", async () => {
  const { rerender } = render(control());
  await userEvent.click(screen.getByRole("button", { name: "Publish & lock" }));

  rerender(control({ canPublish: false }));

  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  const trigger = screen.getByRole("button", { name: "Nothing to publish" });
  expect(trigger).toHaveAttribute("aria-disabled", "true");
  await waitFor(() => expect(trigger).toHaveFocus());
  await userEvent.click(trigger);
  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
});

it("keeps a sent confirmation open when eligibility is lost before the answer", async () => {
  const { rerender } = render(control());
  await userEvent.click(screen.getByRole("button", { name: "Publish & lock" }));
  await userEvent.click(screen.getByRole("button", { name: "Publish anyway" }));

  rerender(control({ canPublish: false, isPending: true }));

  expect(screen.getByRole("alertdialog")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Publishing…" })).toBeDisabled();
});

it("does not reopen the publish confirmation after someone else published", async () => {
  const { rerender } = render(control());
  await userEvent.click(screen.getByRole("button", { name: "Publish & lock" }));

  rerender(control({ periodStatus: "published" }));
  rerender(control());

  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
});

it("does not promise that reopening a period can be reversed", async () => {
  render(control({ periodStatus: "published" }));
  await userEvent.click(screen.getByRole("button", { name: "Reopen period" }));

  expect(screen.getByRole("alertdialog")).not.toHaveTextContent("can be reversed");
});
