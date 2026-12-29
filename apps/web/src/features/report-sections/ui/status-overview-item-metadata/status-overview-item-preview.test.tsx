import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { I18nProvider } from "../../../../i18n/provider";
import type { StatusOverviewItem } from "../../model/status-overview-next-step/status-overview";
import { RecordConfirmation } from "./status-overview-item-metadata";
import { StatusOverviewItemPreview } from "./status-overview-item-preview";

const item: StatusOverviewItem = {
  key: "item-1",
  recordId: "item-1",
  source: "current",
  editTarget: { recordId: "item-1", source: "current" },
  stableId: "stable-1",
  text: "Original text",
  tag: "feature",
  stageNames: ["Development"],
  pausedReason: null,
  resolution: null,
  outcomeHistory: [],
  comments: [],
  canResolve: false,
  canRestore: false,
  workflowStatus: "in_progress",
  continuity: "continued",
};

const STATUS_BUTTON = "Choose outcome: Original text. Status: In progress";
const MENU_TRIGGER = "All statuses: Original text";

describe("StatusOverviewItemPreview at rest", () => {
  it("keeps the record title and its status on paper, not the edit action", () => {
    render(<StatusOverviewItemPreview item={item} onEditItem={vi.fn()} onSetStatus={vi.fn()} />);

    const printed = (name: string) => screen.getByRole("button", { name }).dataset.printContent;
    expect(printed("Original text: Edit text, This week")).toBe("true");
    expect(printed(MENU_TRIGGER)).toBe("true");
  });

  it("names the title with the priority it shows", () => {
    render(<StatusOverviewItemPreview item={{ ...item, priorityRank: 2 }} onEditItem={vi.fn()} />);

    expect(
      screen.getByRole("button", { name: "Original text, Priority: Edit text, This week" }),
    ).toHaveTextContent("Priority");
  });

  it("names the status icon with the full update text, like Edit item", () => {
    const text = `A long update ${"that keeps going ".repeat(8)}to the end`;
    render(
      <StatusOverviewItemPreview
        item={{ ...item, text }}
        onEditItem={vi.fn()}
        onSetStatus={vi.fn()}
      />,
    );

    expect(
      screen.getByRole("button", {
        name: `All statuses: ${text}`,
      }),
    ).toBeVisible();
    expect(screen.getByRole("button", { name: `${text}: Edit text, This week` })).toBeVisible();
  });

  it("shows the status icon, the text and a short stage badge only", () => {
    render(
      <StatusOverviewItemPreview
        item={{ ...item, pausedReason: "Waiting", canResolve: true }}
        onEditItem={vi.fn()}
        onMoveItem={vi.fn()}
        onResolvePlan={vi.fn()}
        onSetStatus={vi.fn()}
      />,
    );

    expect(screen.getByRole("button", { name: MENU_TRIGGER })).toBeVisible();
    expect(
      screen.getByRole("button", {
        name: "Original text: Edit text, This week",
      }),
    ).toBeVisible();
    // No permanent text button and no metadata line.
    for (const label of [
      "Update progress",
      "More actions",
      "Edit item",
      "Edit details",
      "Plan this work",
    ]) {
      expect(screen.queryByText(label, { exact: true })).toBeNull();
    }
    expect(screen.queryByText(/In progress/)).toBeNull();
    expect(screen.queryByText(/Paused:/)).toBeNull();
    expect(screen.queryByText("feature")).toBeNull();
    expect(screen.getByRole("img", { name: "Stage: Development" })).toBeVisible();
  });

  it("names each stage icon", () => {
    render(
      <StatusOverviewItemPreview item={{ ...item, stageNames: ["Development", "Testing"] }} />,
    );

    for (const stage of ["Development", "Testing"])
      expect(screen.getByRole("img", { name: `Stage: ${stage}` })).toBeVisible();
  });

  it("keeps the unplanned meaning in the status name, not as a badge", () => {
    render(<StatusOverviewItemPreview item={{ ...item, continuity: "unplanned" }} />);

    expect(screen.queryByText("Unplanned")).not.toBeInTheDocument();
    expect(screen.getByRole("img", { name: /· Unplanned$/ })).toBeInTheDocument();
  });

  it("preserves the unplanned description when the icon becomes a menu trigger", () => {
    render(
      <StatusOverviewItemPreview
        item={{ ...item, continuity: "unplanned" }}
        onSetStatus={vi.fn()}
      />,
    );
    expect(screen.getByRole("button", { name: MENU_TRIGGER })).toHaveAccessibleDescription(
      "In progress · Unplanned",
    );
    expect(screen.queryByText("Unplanned")).not.toBeInTheDocument();
  });

  it("wraps a long update and opens its full text", async () => {
    const user = userEvent.setup();
    const text = "Long update ".repeat(12).trim();
    render(<StatusOverviewItemPreview item={{ ...item, text }} />);
    expect(screen.getByText(text)).not.toHaveClass("line-clamp-2");
    await user.click(screen.getByRole("button", { name: `${text}: View text, This week` }));
    expect(screen.getByRole("dialog", { name: "Item" })).toHaveTextContent(text);
  });

  it("keeps the full visible text inside the accessible name of the title button", () => {
    const text = "Long update ".repeat(12).trim();
    render(<StatusOverviewItemPreview item={{ ...item, text }} onEditItem={vi.fn()} />);
    expect(screen.getByRole("button", { name: /Edit text/ })).toHaveAccessibleName(
      `${text}: Edit text, This week`,
    );
  });

  it("renders no mutation controls and no status menu when no handlers are provided", () => {
    render(<StatusOverviewItemPreview item={{ ...item, canResolve: true }} />);

    expect(screen.getByText("Original text")).toBeVisible();
    expect(screen.getAllByRole("button")).toHaveLength(1);
    expect(screen.getByRole("img", { name: STATUS_BUTTON })).toBeVisible();
  });
});

describe("StatusOverviewItemPreview revealed actions", () => {
  it("edits the description in place, saves on Enter, and restores focus", async () => {
    const user = userEvent.setup();
    const onEditItemText = vi.fn();
    const onEditItem = vi.fn();
    render(
      <StatusOverviewItemPreview
        item={item}
        onEditItem={onEditItem}
        onEditItemText={onEditItemText}
      />,
    );

    const trigger = screen.getByRole("button", {
      name: "Original text: Edit text, This week",
    });
    await user.click(trigger);
    const field = screen.getByRole("textbox", { name: "Edit item text" });
    expect(field.closest("[data-overview-item-preview]")).not.toBeNull();
    await user.clear(field);
    await user.type(field, "Edited text{Enter}");

    expect(onEditItemText).toHaveBeenCalledExactlyOnceWith(item, "Edited text");
    expect(onEditItem).not.toHaveBeenCalled();
    expect(
      screen.getByRole("button", {
        name: "Original text: Edit text, This week",
      }),
    ).toHaveFocus();
  });

  it("edits a standalone Next description inline", async () => {
    const user = userEvent.setup();
    const next = {
      ...item,
      source: "next" as const,
      workflowStatus: "planned" as const,
      editTarget: { recordId: "item-1", source: "next" as const },
    };
    const onEditItem = vi.fn();
    const onEditItemText = vi.fn();
    render(
      <StatusOverviewItemPreview
        item={next}
        onEditItem={onEditItem}
        onEditItemText={onEditItemText}
      />,
    );

    await user.click(
      screen.getByRole("button", {
        name: "Original text: Edit text, Next week",
      }),
    );
    const field = screen.getByRole("textbox", { name: "Edit item text" });
    await user.clear(field);
    await user.type(field, "Updated next commitment{Enter}");

    expect(onEditItemText).toHaveBeenCalledExactlyOnceWith(next, "Updated next commitment");
    expect(onEditItem).not.toHaveBeenCalled();
  });

  it("opens the detailed editor from the separate pencil action", async () => {
    const user = userEvent.setup();
    const onEditItem = vi.fn();
    render(<StatusOverviewItemPreview item={item} onEditItem={onEditItem} />);

    await user.click(screen.getByRole("button", { name: "Edit details: Original text" }));

    expect(onEditItem).toHaveBeenCalledExactlyOnceWith(item.editTarget);
  });

  it("commits non-empty text when focus moves outside the editor", async () => {
    const user = userEvent.setup();
    const onEditItemText = vi.fn();
    const onEditItem = vi.fn();
    render(
      <>
        <StatusOverviewItemPreview
          item={item}
          onEditItem={onEditItem}
          onEditItemText={onEditItemText}
        />
        <button type="button">Continue</button>
      </>,
    );

    await user.click(
      screen.getByRole("button", {
        name: "Original text: Edit text, This week",
      }),
    );
    const field = screen.getByRole("textbox", { name: "Edit item text" });
    await user.clear(field);
    await user.type(field, "Saved on blur");
    await user.click(screen.getByRole("button", { name: "Continue" }));

    expect(onEditItemText).toHaveBeenCalledExactlyOnceWith(item, "Saved on blur");
    expect(onEditItem).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Continue" })).toHaveFocus();
  });

  it("cancels inline text without saving and inserts a line break with Shift+Enter", async () => {
    const user = userEvent.setup();
    const onEditItemText = vi.fn();
    render(<StatusOverviewItemPreview item={item} onEditItemText={onEditItemText} />);

    await user.click(
      screen.getByRole("button", {
        name: "Original text: Edit text, This week",
      }),
    );
    const field = screen.getByRole("textbox", { name: "Edit item text" });
    await user.type(field, "{Shift>}{Enter}{/Shift}second line");
    expect(field).toHaveValue("Original text\nsecond line");
    await user.keyboard("{Escape}");

    expect(onEditItemText).not.toHaveBeenCalled();
    expect(
      screen.getByRole("button", {
        name: "Original text: Edit text, This week",
      }),
    ).toHaveFocus();
  });

  it("opens the editor from text and keeps secondary actions off the row", async () => {
    const user = userEvent.setup();
    const onMoveItem = vi.fn();
    const onEditItem = vi.fn();
    render(
      <StatusOverviewItemPreview
        item={item}
        onEditItem={onEditItem}
        onMoveItem={onMoveItem}
        onResolvePlan={vi.fn()}
      />,
    );

    expect(screen.queryByRole("button", { name: /More actions/ })).toBeNull();
    await user.click(
      screen.getByRole("button", {
        name: "Original text: Edit text, This week",
      }),
    );
    expect(onEditItem).toHaveBeenCalledWith(item.editTarget);

    expect(screen.queryByRole("button", { name: /^(Move|Discussion)/ })).toBeNull();
    expect(onMoveItem).not.toHaveBeenCalled();
  });

  it("reaches the terminal outcome from the status menu, one level deep", async () => {
    const user = userEvent.setup();
    const onResolvePlan = vi.fn();
    render(
      <StatusOverviewItemPreview
        item={{ ...item, canResolve: true }}
        onEditItem={vi.fn()}
        onSetStatus={vi.fn()}
        onResolvePlan={onResolvePlan}
      />,
    );

    await user.click(screen.getByRole("button", { name: MENU_TRIGGER }));
    await user.click(screen.getByRole("menuitem", { name: "Won’t do…" }));
    expect(onResolvePlan).toHaveBeenCalledWith(
      expect.objectContaining({ key: "item-1" }),
      "resolve:current:stable-1",
    );
  });

  it("describes carried work without asking the reader to confirm it", () => {
    render(<RecordConfirmation item={{ ...item, needsConfirmation: true }} />);
    expect(screen.getByText("Carried status unconfirmed")).toBeVisible();
    expect(screen.queryByText(/Confirm the status/)).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("withholds the terminal outcome while a carried item is unconfirmed", async () => {
    const user = userEvent.setup();
    render(
      <StatusOverviewItemPreview
        item={{ ...item, needsConfirmation: true, canResolve: true }}
        onEditItem={vi.fn()}
        onSetStatus={vi.fn()}
        onResolvePlan={vi.fn()}
      />,
    );

    await user.click(screen.getByRole("button", { name: /^Carried status unconfirmed$/ }));
    expect(screen.getByRole("menuitem", { name: "Won’t do…" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
  });

  it("keeps a completed item editable but not movable and not clickable by text", () => {
    render(
      <StatusOverviewItemPreview
        item={{ ...item, workflowStatus: "done" }}
        onEditItem={vi.fn()}
        onMoveItem={vi.fn()}
        onResolvePlan={vi.fn()}
        onSetStatus={vi.fn()}
      />,
    );

    expect(screen.queryByRole("button", { name: /Edit item/ })).toBeNull();
    expect(
      screen.getByRole("button", {
        name: "Original text: Edit text, This week",
      }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Move .* week$/ })).toBeNull();
  });

  it("keeps a resolved item restorable with its reason and no competing controls", async () => {
    const user = userEvent.setup();
    const resolved = {
      ...item,
      editTarget: null,
      canResolve: false,
      canRestore: true,
      resolution: {
        kind: "wont_do" as const,
        eventId: "50000000-0000-4000-8000-000000000030",
        reason: "Scope removed",
        actorId: "50000000-0000-4000-8000-000000000031",
        actorName: "Test Lead",
        occurredAt: "2026-09-05T12:00:00.000Z",
        previousState: {
          type: "current" as const,
          workflowStatus: "in_progress" as const,
          pausedReason: null,
          nextStepText: null,
          text: "Original text",
        },
      },
    };
    const onRestorePlan = vi.fn();
    render(
      <StatusOverviewItemPreview
        item={resolved}
        onResolvePlan={vi.fn()}
        onSetStatus={vi.fn()}
        onRestorePlan={onRestorePlan}
      />,
    );

    expect(
      screen.getByRole("img", {
        name: "Choose outcome: Original text. Status: Won't do",
      }),
    ).toBeVisible();
    expect(screen.getByText("Won't do · Scope removed")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /More actions/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Edit details/ })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Restore" }));
    expect(onRestorePlan).toHaveBeenCalledWith(resolved, "restore:current:stable-1");
  });

  it("keeps Last week read-only", async () => {
    const user = userEvent.setup();
    const previous = {
      ...item,
      source: "previous" as const,
      editTarget: null,
      canResolve: true,
    };
    const onPlanItem = vi.fn();
    render(
      <StatusOverviewItemPreview
        item={previous}
        onPlanItem={onPlanItem}
        onResolvePlan={vi.fn()}
        onEditItem={vi.fn()}
        onMoveItem={vi.fn()}
        onConfirmItem={vi.fn()}
        onSetStatus={vi.fn()}
      />,
    );

    expect(screen.getByText("Original text")).toBeVisible();
    expect(screen.getByRole("img", { name: STATUS_BUTTON })).toBeVisible();
    await user.click(screen.getByText("Original text"));
    expect(onPlanItem).not.toHaveBeenCalled();
    expect(
      screen.queryByRole("button", {
        name: /Status of|More actions|Edit/,
      }),
    ).toBeNull();
  });
});

it("opens the carried work for review even with an existing status", () => {
  const carried = {
    ...item,
    text: "Собрать макет",
    workflowStatus: "in_progress" as const,
    needsConfirmation: true,
  };
  const onClarify = vi.fn();
  render(
    <I18nProvider initialLocale="ru">
      <RecordConfirmation item={carried} onClarify={onClarify} compact />
    </I18nProvider>,
  );
  const button = screen.getByRole("button", {
    name: "Проверить статус перенесённой работы «Собрать макет» в редакторе",
  });
  expect(button).toHaveTextContent("Проверить статус");
  fireEvent.click(button);
  expect(onClarify).toHaveBeenCalledExactlyOnceWith(carried);
});

it("omits the prompt and action for ordinary work", () => {
  const { container } = render(
    <RecordConfirmation item={{ ...item, needsConfirmation: false }} onClarify={vi.fn()} />,
  );
  expect(container).toBeEmptyDOMElement();
});
