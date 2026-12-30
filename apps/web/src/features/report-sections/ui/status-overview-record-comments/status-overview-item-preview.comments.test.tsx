// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";

import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";

import { showOnPhone } from "../../../../shared/hooks/viewport/show-on-phone.test-support";
import { focusReviewRecord } from "../../../../shared/ui/feedback/review-record-focus";
import type { StatusOverviewItem } from "../../model/status-overview-next-step/status-overview";
import { setupPanel } from "../overview-record-panel/overview-record-panel.test-support";
import { StatusOverviewItemPreview } from "../status-overview-item-metadata/status-overview-item-preview";
import { OverviewLayoutContext } from "../week-page/overview-layout-context";

const item: StatusOverviewItem = {
  key: "current:one",
  recordId: "one",
  source: "current",
  editTarget: { recordId: "one", source: "current" },
  stableId: "one",
  text: "First item",
  tag: "feature",
  stageNames: [],
  pausedReason: null,
  resolution: null,
  outcomeHistory: [],
  comments: [],
  canResolve: false,
  canRestore: false,
  workflowStatus: "in_progress",
  continuity: "continued",
};
const comment = {
  id: "comment-one",
  reviewerId: "reviewer",
  reviewerName: "Head",
  text: "First item feedback",
  createdAt: new Date("2026-09-10T09:00:00Z"),
};

afterEach(() => {
  vi.unstubAllGlobals();
});

it("offers discussion only in the phone actions menu", async () => {
  showOnPhone();
  const user = userEvent.setup();
  render(
    <OverviewLayoutContext value="week-page">
      <StatusOverviewItemPreview item={{ ...item, comments: [comment] }} />
    </OverviewLayoutContext>,
  );
  expect(document.querySelector("[data-review-discussion]")).toBeNull();
  await user.click(screen.getByRole("button", { name: "Actions: First item" }));
  await user.click(screen.getByRole("menuitem", { name: "Discussion (1)" }));
  expect(screen.getByText(comment.text)).toBeVisible();
  expect(screen.queryByRole("menu")).toBeNull();
});

it("removes the classic row discussion action while the editor owns it", () => {
  setupPanel(false, { record: { ...item, recordId: "item-1", comments: [comment] } });
  expect(screen.getByRole("dialog")).toBeVisible();
  expect(document.querySelector("[data-review-discussion]")).toBeNull();
});

it("offers one discussion from the weekly toolbar and returns focus to it", async () => {
  const user = userEvent.setup();
  render(
    <OverviewLayoutContext.Provider value="week-page">
      <StatusOverviewItemPreview item={{ ...item, comments: [comment] }} onEditItem={vi.fn()} />
    </OverviewLayoutContext.Provider>,
  );
  const trigger = screen.getByRole("button", { name: "1 comment: First item" });
  expect(trigger.closest(".week-record-tools")).toBeInTheDocument();
  expect(document.querySelectorAll("[data-review-discussion]")).toHaveLength(1);
  await user.click(trigger);
  expect(screen.getByText(comment.text)).toBeVisible();
  await user.keyboard("{Escape}");
  expect(trigger).toHaveFocus();
});

it("keeps only the open reader's discussion action", async () => {
  const user = userEvent.setup();
  render(<StatusOverviewItemPreview item={{ ...item, comments: [comment] }} />);
  await user.click(screen.getByRole("button", { name: /View text/ }));
  expect(screen.getByRole("button", { name: "Discussion (1)" })).toBeVisible();
  expect(document.querySelector("[data-review-discussion]")).toBeNull();
});

it("opens the empty comments region and returns focus on close", async () => {
  const user = userEvent.setup();
  render(<StatusOverviewItemPreview item={item} />);
  await user.click(screen.getByRole("button", { name: /View text/ }));
  const opener = screen.getByRole("button", { name: "Discussion (0)" });
  opener.focus();
  await user.keyboard("{Enter}");
  const region = screen.getByRole("region", {
    name: "Comments for First item",
  });
  expect(within(region).getByText("No comments yet.")).toBeVisible();
  await user.click(within(region).getByRole("button", { name: "Close comments" }));
  expect(screen.queryByRole("region", { name: "Comments for First item" })).toBeNull();
  expect(opener).toHaveFocus();
});

it("lets keyboard users reach close after opening and restores focus", async () => {
  const user = userEvent.setup();
  render(
    <StatusOverviewItemPreview item={{ ...item, comments: [comment] }} onEditItem={vi.fn()} />,
  );
  const opener = screen.getByRole("button", {
    name: "1 comment: First item",
  });
  opener.focus();
  await user.keyboard("{Enter}");
  expect(screen.getByRole("heading", { name: "Discussion" })).toHaveFocus();
  await user.tab();
  expect(screen.getByRole("button", { name: "Close comments" })).toHaveFocus();
  await user.keyboard("{Enter}");
  expect(opener).toHaveFocus();
});

it("does not carry an open region to a different item in a reused card", async () => {
  const user = userEvent.setup();
  const { rerender } = render(
    <StatusOverviewItemPreview item={{ ...item, comments: [comment] }} onEditItem={vi.fn()} />,
  );
  await user.click(screen.getByRole("button", { name: "1 comment: First item" }));
  const second = {
    ...item,
    comments: [comment],
    key: "current:two",
    recordId: "two",
    stableId: "two",
    text: "Second item",
    editTarget: { recordId: "two", source: "current" as const },
  };
  rerender(<StatusOverviewItemPreview item={second} onEditItem={vi.fn()} />);
  expect(screen.queryByRole("region", { name: "Comments for Second item" })).toBeNull();
  expect(screen.getByRole("button", { name: "1 comment: Second item" })).toHaveAttribute(
    "aria-expanded",
    "false",
  );
  rerender(
    <StatusOverviewItemPreview item={{ ...item, comments: [comment] }} onEditItem={vi.fn()} />,
  );
  expect(screen.queryByRole("region", { name: "Comments for First item" })).toBeNull();
  expect(screen.getByRole("button", { name: "1 comment: First item" })).toHaveAttribute(
    "aria-expanded",
    "false",
  );
});

it("uses a plain read-comment icon, not an add-comment icon", () => {
  render(
    <StatusOverviewItemPreview item={{ ...item, comments: [comment] }} onEditItem={vi.fn()} />,
  );
  const opener = screen.getByRole("button", {
    name: "1 comment: First item",
  });
  expect(opener.querySelector(".lucide-message-square")).not.toBeNull();
  expect(opener.querySelector(".lucide-message-square-plus")).toBeNull();
});

it("keeps ordinary record focus outside the discussion", () => {
  render(
    <StatusOverviewItemPreview item={{ ...item, comments: [comment] }} onEditItem={vi.fn()} />,
  );
  const card = screen.getByRole("group");
  card.focus();
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(card).toHaveFocus();
});

it("exposes reviewer feedback when navigating to the record anchor", async () => {
  render(
    <StatusOverviewItemPreview item={{ ...item, comments: [comment] }} onEditItem={vi.fn()} />,
  );
  focusReviewRecord("review-record:item:one");
  await waitFor(() => {
    expect(screen.getByText("First item feedback")).toBeVisible();
  });
});

it("shows only the selected item's comments once and offers no composer", async () => {
  const user = userEvent.setup();
  const second = {
    ...item,
    key: "current:two",
    recordId: "two",
    stableId: "two",
    text: "Second item",
    editTarget: { recordId: "two", source: "current" as const },
    comments: [{ ...comment, id: "two", text: "Second item feedback" }],
  };
  render(
    <>
      <StatusOverviewItemPreview item={{ ...item, comments: [comment] }} onEditItem={vi.fn()} />
      <StatusOverviewItemPreview item={second} onEditItem={vi.fn()} />
    </>,
  );
  await user.click(screen.getByRole("button", { name: "1 comment: First item" }));
  const region = screen.getByRole("region", {
    name: "Comments for First item",
  });
  expect(within(region).getByText("First item feedback")).toBeVisible();
  expect(screen.getAllByText("First item feedback")).toHaveLength(1);
  expect(within(region).queryByText("Second item feedback")).toBeNull();
  expect(within(region).queryByRole("textbox")).toBeNull();
});

it("keeps the comments control on a resolved own item", async () => {
  const user = userEvent.setup();
  render(
    <StatusOverviewItemPreview
      item={{
        ...item,
        comments: [comment],
        editTarget: null,
        canRestore: true,
      }}
      onRestorePlan={vi.fn()}
    />,
  );
  await user.click(screen.getByRole("button", { name: "1 comment: First item" }));
  expect(screen.getByRole("region", { name: "Comments for First item" })).toBeVisible();
});
