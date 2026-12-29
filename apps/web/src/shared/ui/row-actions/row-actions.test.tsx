import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { I18nProvider } from "../../../i18n/provider";
import { RowActions } from "./row-actions";

describe("RowActions", () => {
  it("renders the shared Edit button and invokes its handler", async () => {
    const onEdit = vi.fn();
    render(<RowActions name="Alice" edit={{ ariaLabel: "Edit Alice", onClick: onEdit }} />);

    const edit = screen.getByRole("button", { name: "Edit Alice" });
    expect(edit).toHaveTextContent("Edit");
    await userEvent.click(edit);
    expect(onEdit).toHaveBeenCalledOnce();
  });

  it("keeps edit and menu on one line at desktop widths", () => {
    render(
      <RowActions
        name="Alice"
        edit={{ ariaLabel: "Edit Alice", onClick: vi.fn() }}
        items={[{ key: "archive", label: "Archive", onSelect: vi.fn() }]}
      />,
    );

    expect(screen.getByRole("button", { name: "Edit Alice" }).parentElement).toHaveClass(
      "sm:flex-nowrap",
      "sm:justify-end",
    );
  });

  it("opens the labeled menu, passes the trigger and styles destructive items", async () => {
    const user = userEvent.setup();
    const onDelete = vi.fn();
    const onArchive = vi.fn();
    render(
      <RowActions
        name="Alice"
        edit={{ ariaLabel: "Edit Alice", onClick: vi.fn() }}
        items={[
          { key: "archive", label: "Archive", onSelect: onArchive },
          { key: "delete", label: "Delete user", destructive: true, onSelect: onDelete },
        ]}
      />,
    );

    const trigger = screen.getByRole("button", { name: "More actions for Alice" });
    await user.click(trigger);
    const deleteItem = screen.getByRole("menuitem", { name: "Delete user" });
    expect(deleteItem).toHaveAttribute("data-variant", "destructive");
    expect(screen.getByRole("menuitem", { name: "Archive" })).toHaveAttribute(
      "data-variant",
      "default",
    );

    await user.click(deleteItem);
    expect(onDelete).toHaveBeenCalledWith(trigger);
    expect(onArchive).not.toHaveBeenCalled();
  });

  it("disables a menu item with its reason and skips selection", async () => {
    const user = userEvent.setup();
    const onDelete = vi.fn();
    render(
      <RowActions
        name="Alice"
        items={[
          {
            key: "delete",
            label: "Delete user",
            destructive: true,
            disabled: true,
            disabledReason: "You cannot delete yourself",
            onSelect: onDelete,
          },
        ]}
      />,
    );

    await user.click(screen.getByRole("button", { name: "More actions for Alice" }));
    const item = screen.getByRole("menuitem", { name: "Delete user" });
    expect(item).toHaveAttribute("aria-disabled", "true");
    expect(item).not.toHaveAttribute("title");
    expect(item).toHaveAccessibleDescription("You cannot delete yourself");
    expect(screen.getByText("You cannot delete yourself")).toBeVisible();
    await user.click(item);
    expect(onDelete).not.toHaveBeenCalled();
  });

  it("caps the menu to the viewport and wraps a long hint for narrow screens", async () => {
    const user = userEvent.setup();
    const hint = "You cannot deactivate or delete your own account. Ask another administrator.";
    render(
      <RowActions
        name="Alice"
        items={[
          {
            key: "deactivate",
            label: "Deactivate",
            disabled: true,
            disabledReason: hint,
            onSelect: vi.fn(),
          },
        ]}
      />,
    );

    await user.click(screen.getByRole("button", { name: "More actions for Alice" }));

    // jsdom has no layout, so the contract is the classes that cap the panel
    // width to the viewport and let the hint wrap inside it.
    expect(screen.getByRole("menu", { name: "More actions for Alice" })).toHaveClass(
      "max-w-[calc(100vw-2rem)]",
    );
    expect(screen.getByText(hint)).toHaveClass("whitespace-normal", "break-words");
  });

  it("keeps a disabled edit button focusable with its reason and blocks its handler", async () => {
    const user = userEvent.setup();
    const onEdit = vi.fn();
    render(
      <RowActions
        name="Alice"
        edit={{
          ariaLabel: "Edit Alice",
          onClick: onEdit,
          disabled: true,
          disabledReason: "You cannot edit your own account",
        }}
      />,
    );

    const edit = screen.getByRole("button", { name: "Edit Alice" });
    expect(edit).toHaveAttribute("aria-disabled", "true");
    expect(edit).not.toBeDisabled();
    expect(edit).not.toHaveAttribute("title");
    edit.focus();
    expect(await screen.findByRole("tooltip")).toHaveTextContent(
      "You cannot edit your own account",
    );
    await user.click(edit);
    expect(onEdit).not.toHaveBeenCalled();
  });

  it("renders a primary state action and omits an empty menu", async () => {
    const onPublish = vi.fn();
    render(
      <RowActions
        name="May 4–10, 2026"
        primaryAction={{ label: "Publish", onClick: onPublish, testId: "action-publish-1" }}
      />,
    );

    const publish = screen.getByTestId("action-publish-1");
    expect(publish).toHaveTextContent("Publish");
    expect(screen.queryByRole("button", { name: /More actions/ })).not.toBeInTheDocument();
    await userEvent.click(publish);
    expect(onPublish).toHaveBeenCalledOnce();
  });

  it("translates the shared labels in Russian", () => {
    render(
      <I18nProvider initialLocale="ru">
        <RowActions
          name="Иванова Алиса"
          edit={{ ariaLabel: "Изменить: Иванова Алиса", onClick: vi.fn() }}
          items={[{ key: "archive", label: "В архив", onSelect: vi.fn() }]}
        />
      </I18nProvider>,
    );

    expect(screen.getByRole("button", { name: "Изменить: Иванова Алиса" })).toHaveTextContent(
      "Изменить",
    );
    expect(
      screen.getByRole("button", { name: "Дополнительные действия: Иванова Алиса" }),
    ).toBeInTheDocument();
  });
});

it("returns the menu portal to the document after switching from phone to desktop", async () => {
  const user = userEvent.setup();
  const items = [{ key: "archive", label: "Archive", onSelect: vi.fn() }];
  const row = (phoneMenu: boolean) => (
    <main>
      <RowActions name="Alice" items={items} phoneMenu={phoneMenu} />
    </main>
  );
  const { rerender } = render(row(true));
  const main = screen.getByRole("main");
  const trigger = screen.getByRole("button", { name: "More actions for Alice" });
  await user.click(trigger);
  expect(main).toContainElement(screen.getByRole("menu"));
  await user.keyboard("{Escape}");

  rerender(row(false));
  await user.click(trigger);
  expect(main).not.toContainElement(screen.getByRole("menu"));
});
