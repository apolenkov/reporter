// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";

import { PublishLockButton } from "../publish-lock-button";

it("drops focus to the page when eligibility is lost under an open confirmation", async () => {
  const onPublish = vi.fn();
  const control = (canPublish: boolean) => (
    <PublishLockButton
      pendingCount={0}
      totalLeads={6}
      periodStatus="open"
      onPublish={onPublish}
      onReopen={vi.fn()}
      canPublish={canPublish}
    />
  );
  const { rerender } = render(control(true));
  await userEvent.click(screen.getByRole("button", { name: "Publish & lock" }));
  expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus();

  rerender(control(false));

  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  expect(document.body).toHaveFocus();
  expect(onPublish).not.toHaveBeenCalled();
});
