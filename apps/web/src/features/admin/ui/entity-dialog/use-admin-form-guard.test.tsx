import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { type JSX, useState } from "react";
import { describe, expect, it, vi } from "vitest";

import { SessionContext } from "../../../../shared/lib/auth/session-provider";
import { EMPTY_ACTIVITY_FORM } from "../../model/activity-form";
import { EMPTY_GROUP_FORM } from "../../model/admin-types/group-form";
import { EMPTY_PRODUCT_FORM } from "../../model/admin-types/product-form";
import { emptyForm } from "../../model/timezone-options/user-form";
import { ActivityEditDialog } from "../activities-table/activity-edit-dialog";
import { GroupEditDialog } from "../groups/group-edit-dialog";
import { ProductEditDialog } from "../jobs-tab/product-edit-dialog";
import { UserEditDialog } from "../use-products-tab-state/user-edit-dialog";

interface HostProps {
  readonly onClose: () => void;
}

const common = { canSave: true, isSaving: false, failure: undefined, onSave: vi.fn() };

function UserHost({ onClose }: HostProps) {
  const [form, setForm] = useState(() => emptyForm([]));
  return (
    <SessionContext.Provider
      value={{ user: null, organization: null, isLoading: false, isAuthenticated: false }}
    >
      <UserEditDialog
        {...common}
        editingUser={null}
        form={form}
        onFormChange={setForm}
        groupOptions={[]}
        activeGroups={[]}
        onClose={onClose}
      />
    </SessionContext.Provider>
  );
}

function ProductHost({ onClose }: HostProps) {
  const [form, setForm] = useState(EMPTY_PRODUCT_FORM);
  return (
    <ProductEditDialog
      {...common}
      editingProduct={null}
      form={form}
      onFormChange={setForm}
      leads={[]}
      retainedOwner={undefined}
      leadProductCount={0}
      onClose={onClose}
    />
  );
}

function ActivityHost({ onClose }: HostProps) {
  const [form, setForm] = useState(EMPTY_ACTIVITY_FORM);
  return (
    <ActivityEditDialog
      {...common}
      editingActivity={null}
      form={form}
      onFormChange={setForm}
      groups={[]}
      products={[]}
      onClose={onClose}
    />
  );
}

function GroupHost({ onClose }: HostProps) {
  const [form, setForm] = useState(EMPTY_GROUP_FORM);
  return (
    <GroupEditDialog
      {...common}
      editingGroup={null}
      form={form}
      onFormChange={setForm}
      headCandidates={[]}
      products={[]}
      canArchive
      onClose={onClose}
    />
  );
}

const HOSTS: readonly [string, (props: HostProps) => JSX.Element][] = [
  ["user", UserHost],
  ["product", ProductHost],
  ["activity", ActivityHost],
  ["group", GroupHost],
];

const WAYS_OUT: readonly [string, () => Promise<unknown>][] = [
  ["Escape", () => userEvent.keyboard("{Escape}")],
  ["a click outside", () => userEvent.click(screen.getByTestId("crud-sheet"))],
  ["Cancel", () => userEvent.click(screen.getByRole("button", { name: "Cancel" }))],
];

const firstField = () => {
  const [field] = screen.getAllByRole("textbox");
  if (!field) throw new Error("The dialog has no text field");
  return field;
};

// Table-driven case: the callback arguments follow the case-tuple positions.
describe.each(HOSTS)("%s dialog", (_name, Host) => {
  // Table-driven case: the callback arguments follow the case-tuple positions.
  it.each(WAYS_OUT)("asks before %s drops typed text", async (_way, leave) => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<Host onClose={onClose} />);
    await user.type(firstField(), "Typed");

    await leave();
    expect(onClose).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Keep editing" }));
    expect(firstField()).toHaveValue("Typed");

    await leave();
    await user.click(screen.getByRole("button", { name: "Discard" }));
    expect(onClose).toHaveBeenCalledOnce();
  });

  // Table-driven case: the callback arguments follow the case-tuple positions.
  it.each(WAYS_OUT)("closes at once on %s when nothing changed", async (_way, leave) => {
    const onClose = vi.fn();
    render(<Host onClose={onClose} />);
    await leave();
    expect(onClose).toHaveBeenCalledOnce();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });
});
