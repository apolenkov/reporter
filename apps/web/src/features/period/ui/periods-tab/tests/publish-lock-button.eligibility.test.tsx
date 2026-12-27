// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";

import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";

import { PublishLockButton } from "../publish-lock-button";

function control(
  props: {
    readonly canPublish?: boolean;
    readonly isPending?: boolean;
    readonly periodStatus?: "open" | "published";
    readonly failure?: string;
    readonly refreshRequired?: { readonly retrying: boolean; readonly onRetry: () => void };
    readonly onPublish?: (onSuccess: () => void) => void;
    readonly onClearFailure?: () => void;
  } = {},
) {
  return (
    <PublishLockButton
      pendingCount={0}
      totalLeads={6}
      periodStatus={props.periodStatus ?? "open"}
      onPublish={props.onPublish ?? vi.fn()}
      onReopen={vi.fn()}
      canPublish={props.canPublish ?? true}
      isPending={props.isPending ?? false}
      failure={props.failure}
      refreshRequired={props.refreshRequired}
      onClearFailure={props.onClearFailure}
    />
  );
}

it("returns focus to the publish control when eligibility is lost", async () => {
  const { rerender } = render(control());
  await userEvent.click(screen.getByRole("button", { name: "Publish" }));

  rerender(control({ canPublish: false }));

  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  const trigger = screen.getByRole("button", { name: "Nothing to publish" });
  expect(trigger).toHaveAttribute("aria-disabled", "true");
  expect(trigger).not.toHaveAttribute("title");
  await waitFor(() => {
    expect(trigger).toHaveFocus();
  });
  expect(await screen.findByRole("tooltip")).toHaveTextContent(
    "Publish requires at least one submitted section.",
  );
  await userEvent.click(trigger);
  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
});

it("closes the open confirmation when a refresh is demanded while it is shown", async () => {
  const refreshRequired = { retrying: false, onRetry: vi.fn() };
  const { rerender } = render(control());
  await userEvent.click(screen.getByRole("button", { name: "Publish" }));

  rerender(control({ refreshRequired }));

  // Nothing was sent and nothing was refused, so the confirmation retires and
  // the disabled publish beside the retry stays as the only publish control.
  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  expect(screen.getByText("Refresh the data first")).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Retry" }));
  expect(refreshRequired.onRetry).toHaveBeenCalledOnce();
  expect(screen.getByRole("button", { name: "Publish" })).toBeDisabled();
});

it("keeps a sent confirmation open when eligibility is lost before the answer", async () => {
  const { rerender } = render(control());
  await userEvent.click(screen.getByRole("button", { name: "Publish" }));
  await userEvent.click(screen.getByRole("button", { name: "Publish anyway" }));

  rerender(control({ canPublish: false, isPending: true }));

  expect(screen.getByRole("alertdialog")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Publishing…" })).toBeDisabled();
});

it("shows the refusal of a sent request when someone else published first", async () => {
  const onPublish = vi.fn();
  const { rerender } = render(control({ onPublish }));
  await userEvent.click(screen.getByRole("button", { name: "Publish" }));
  await userEvent.click(screen.getByRole("button", { name: "Publish anyway" }));

  rerender(control({ onPublish, periodStatus: "published", isPending: true }));
  expect(screen.getByRole("button", { name: "Publishing…" })).toBeDisabled();

  rerender(control({ onPublish, periodStatus: "published", failure: "Already published" }));
  expect(screen.getByRole("alert")).toHaveTextContent("Already published");
  expect(screen.getByRole("button", { name: "Retry" })).toBeDisabled();
  expect(onPublish).toHaveBeenCalledOnce();

  await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  await waitFor(() => {
    expect(screen.getByRole("button", { name: "Reopen period" })).toHaveFocus();
  });
});

it("hands focus to Reopen when the published status arrives before the answer", async () => {
  let succeed: () => void = () => undefined;
  const onPublish = (onSuccess: () => void) => {
    succeed = onSuccess;
  };
  const { rerender } = render(control({ onPublish }));
  await userEvent.click(screen.getByRole("button", { name: "Publish" }));
  await userEvent.click(screen.getByRole("button", { name: "Publish anyway" }));
  rerender(control({ onPublish, periodStatus: "published", isPending: true }));

  act(() => {
    succeed();
  });
  rerender(control({ onPublish, periodStatus: "published" }));

  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  await waitFor(() => {
    expect(screen.getByRole("button", { name: "Reopen period" })).toHaveFocus();
  });
});

it("does not reopen the publish confirmation after someone else published", async () => {
  const { rerender } = render(control());
  await userEvent.click(screen.getByRole("button", { name: "Publish" }));

  rerender(control({ periodStatus: "published" }));
  rerender(control());

  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
});

it("does not promise that reopening a period can be reversed", async () => {
  render(control({ periodStatus: "published" }));
  await userEvent.click(screen.getByRole("button", { name: "Reopen period" }));

  expect(screen.getByRole("alertdialog")).not.toHaveTextContent("can be reversed");
});

it("forgets a refused reopen when its confirmation is closed", async () => {
  const onClearFailure = vi.fn();
  render(control({ periodStatus: "published", failure: "Refused", onClearFailure }));
  await userEvent.click(screen.getByRole("button", { name: "Reopen period" }));
  onClearFailure.mockClear();

  await userEvent.click(screen.getByRole("button", { name: "Cancel" }));

  expect(onClearFailure).toHaveBeenCalledOnce();
});
