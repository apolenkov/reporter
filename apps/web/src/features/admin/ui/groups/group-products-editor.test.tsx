import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { AdminProductView } from "../../model/admin-types/admin-types";

const attachedQueryMock = vi.fn();
const ownershipQueryMock = vi.fn();
vi.mock("@tanstack/react-query", () => ({
  useQuery: (opts: { queryKey?: readonly string[] }): unknown =>
    (opts.queryKey ?? []).includes("listProductGroupOwnership")
      ? ownershipQueryMock(opts)
      : attachedQueryMock(opts),
}));

vi.mock("../../../../shared/lib/trpc/trpc-context", () => ({
  useTRPC: () => ({
    admin: {
      listGroupProducts: {
        queryOptions: (input: { groupId: string }) => ({
          queryKey: ["admin", "listGroupProducts", input.groupId],
        }),
      },
      listProductGroupOwnership: {
        queryOptions: (input: { productIds: readonly string[] }) => ({
          queryKey: ["admin", "listProductGroupOwnership", input.productIds],
        }),
      },
    },
  }),
}));

import { EMPTY_GROUP_FORM, type GroupFormData } from "../../model/admin-types/group-form";
import { GroupProductsEditor as Editor } from "./group-products-editor";

const productChanges = vi.fn<(changes: GroupFormData["productChanges"]) => void>();

function GroupProductsEditor(props: {
  readonly groupId: string;
  readonly products: readonly AdminProductView[];
}) {
  const [form, setForm] = useState(EMPTY_GROUP_FORM);
  return (
    <Editor
      {...props}
      form={form}
      onFormChange={(next) => {
        productChanges(next.productChanges);
        setForm(next);
      }}
    />
  );
}

const GROUP_ID = "11111111-1111-4111-8111-111111111aaa";

const PRODUCT_A: AdminProductView = {
  id: "p-a",
  name: "Платформа интеграций",
  leadOwnerId: "u-1",
  stages: [],
  status: "active",
};

const PRODUCT_B: AdminProductView = {
  id: "p-b",
  name: "Partner portal",
  leadOwnerId: "u-1",
  stages: [],
  status: "active",
};

const PRODUCT_ARCHIVED: AdminProductView = {
  id: "p-z",
  name: "Old retired product",
  leadOwnerId: "u-1",
  stages: [],
  status: "archived",
};

describe("GroupProductsEditor", () => {
  beforeEach(() => {
    productChanges.mockReset();
    attachedQueryMock.mockReset();
    ownershipQueryMock.mockReset();
    // Default: no product is owned by any group; individual tests override.
    ownershipQueryMock.mockReturnValue({ isLoading: false, data: [] });
  });

  it("renders a loading indicator while the attached-list query is in flight", () => {
    attachedQueryMock.mockReturnValue({ isLoading: true, data: undefined });
    render(<GroupProductsEditor groupId={GROUP_ID} products={[PRODUCT_A, PRODUCT_B]} />);
    expect(screen.getByRole("status", { name: "Loading attached products" })).toHaveAttribute(
      "aria-busy",
      "true",
    );
  });

  it("renders one checkbox per active product, hiding archived ones", () => {
    attachedQueryMock.mockReturnValue({ isLoading: false, data: [] });
    render(
      <GroupProductsEditor
        groupId={GROUP_ID}
        products={[PRODUCT_A, PRODUCT_B, PRODUCT_ARCHIVED]}
      />,
    );
    const list = screen.getByTestId("group-products-list");
    const items = list.querySelectorAll("li");
    expect(items).toHaveLength(2);
    expect(screen.queryByLabelText(/Old retired product/)).toBeNull();
    expect(document.querySelector('[aria-busy="true"]')).toBeNull();
  });

  it("checks already-attached products and unchecks the rest", () => {
    attachedQueryMock.mockReturnValue({
      isLoading: false,
      data: [
        {
          id: PRODUCT_A.id,
          name: PRODUCT_A.name,
          archived: false,
          leadId: "u-1",
          leadName: "Lead",
        },
      ],
    });
    render(<GroupProductsEditor groupId={GROUP_ID} products={[PRODUCT_A, PRODUCT_B]} />);
    const a = screen.getByLabelText(/Toggle Платформа интеграций/);
    const b = screen.getByLabelText(/Toggle Partner portal/);
    expect(a).toBeChecked();
    expect(b).not.toBeChecked();
  });

  it("collects attached and detached products in the form", () => {
    attachedQueryMock.mockReturnValue({
      isLoading: false,
      data: [
        {
          id: PRODUCT_A.id,
          name: PRODUCT_A.name,
          archived: false,
          leadId: "u-1",
          leadName: "Lead",
        },
      ],
    });
    render(<GroupProductsEditor groupId={GROUP_ID} products={[PRODUCT_A, PRODUCT_B]} />);
    const a = screen.getByLabelText(/Toggle Платформа интеграций/);
    const b = screen.getByLabelText(/Toggle Partner portal/);

    fireEvent.click(a);
    fireEvent.click(b);
    expect(a).not.toBeChecked();
    expect(b).toBeChecked();
    expect(productChanges).toHaveBeenLastCalledWith({
      [PRODUCT_A.id]: false,
      [PRODUCT_B.id]: true,
    });
  });

  it("forgets a product that returns to its saved state", () => {
    attachedQueryMock.mockReturnValue({ isLoading: false, data: [] });
    render(<GroupProductsEditor groupId={GROUP_ID} products={[PRODUCT_A]} />);
    const a = screen.getByLabelText(/Toggle Платформа интеграций/);
    fireEvent.click(a);
    fireEvent.click(a);
    expect(a).not.toBeChecked();
    expect(productChanges).toHaveBeenLastCalledWith({});
  });

  it("locks products already attached to another group and shows the owning group", async () => {
    attachedQueryMock.mockReturnValue({ isLoading: false, data: [] });
    ownershipQueryMock.mockReturnValue({
      isLoading: false,
      data: [
        { productId: PRODUCT_A.id, group: null },
        {
          productId: PRODUCT_B.id,
          group: { id: "group-other", name: "Platform Group" },
        },
      ],
    });

    render(<GroupProductsEditor groupId={GROUP_ID} products={[PRODUCT_A, PRODUCT_B]} />);

    const locked = screen.getByLabelText(/Toggle Partner portal/);
    expect(locked).toBeDisabled();
    expect(screen.getByText(/Already attached to Platform Group/)).toBeInTheDocument();

    await userEvent.click(locked);

    expect(productChanges).not.toHaveBeenCalled();
  });

  it("fail-closes the toggles when the ownership query fails", () => {
    attachedQueryMock.mockReturnValue({ isLoading: false, data: [] });
    ownershipQueryMock.mockReturnValue({
      isLoading: false,
      data: undefined,
      isError: true,
    });

    render(<GroupProductsEditor groupId={GROUP_ID} products={[PRODUCT_A, PRODUCT_B]} />);

    const a = screen.getByLabelText(/Toggle Платформа интеграций/);
    const b = screen.getByLabelText(/Toggle Partner portal/);
    expect(a).toBeDisabled();
    expect(b).toBeDisabled();
    expect(a).toHaveAccessibleDescription("Could not load group assignment");
    expect(b).toHaveAccessibleDescription("Could not load group assignment");
    expect(screen.getAllByText(/Could not load group assignment/).length).toBeGreaterThan(0);
  });

  it("fail-closes the toggles when the attached-products query fails", async () => {
    attachedQueryMock.mockReturnValue({
      isLoading: false,
      data: undefined,
      isError: true,
    });
    render(<GroupProductsEditor groupId={GROUP_ID} products={[PRODUCT_A, PRODUCT_B]} />);

    const a = screen.getByLabelText(/Toggle Платформа интеграций/);
    const b = screen.getByLabelText(/Toggle Partner portal/);
    expect(a).toBeDisabled();
    expect(b).toBeDisabled();
    expect(a).toHaveAccessibleDescription("Could not load attached products");
    expect(b).toHaveAccessibleDescription("Could not load attached products");

    await userEvent.click(a);

    expect(productChanges).not.toHaveBeenCalled();
    expect(screen.getAllByText(/Could not load attached products/).length).toBeGreaterThan(0);
  });

  it("shows the attached-products error when no product rows are available", () => {
    attachedQueryMock.mockReturnValue({
      isLoading: false,
      data: undefined,
      isError: true,
    });
    render(<GroupProductsEditor groupId={GROUP_ID} products={[PRODUCT_ARCHIVED]} />);

    expect(
      screen.getByRole("alert", { name: "Could not load attached products" }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/No active products yet/)).toBeNull();
  });

  it("uses one description node when attached and ownership reads both fail", () => {
    attachedQueryMock.mockReturnValue({
      isLoading: false,
      data: [],
      isError: true,
    });
    ownershipQueryMock.mockReturnValue({
      isLoading: false,
      data: [
        {
          productId: PRODUCT_B.id,
          group: { id: "group-other", name: "Platform Group" },
        },
      ],
      isError: true,
    });
    render(<GroupProductsEditor groupId={GROUP_ID} products={[PRODUCT_B]} />);

    const product = screen.getByLabelText(/Toggle Partner portal/);
    const hintId = `group-product-hint-${PRODUCT_B.id}`;
    expect(product).toHaveAttribute("aria-describedby", hintId);
    expect(document.querySelectorAll(`#${hintId}`)).toHaveLength(1);
    expect(product).toHaveAccessibleDescription(
      "Already attached to Platform Group Could not load attached products Could not load group assignment",
    );
  });

  it("keeps an attached archived product visible and detachable", () => {
    attachedQueryMock.mockReturnValue({
      isLoading: false,
      data: [
        {
          id: PRODUCT_ARCHIVED.id,
          name: PRODUCT_ARCHIVED.name,
          archived: true,
          leadId: "u-1",
          leadName: "Lead",
        },
      ],
    });
    render(<GroupProductsEditor groupId={GROUP_ID} products={[PRODUCT_A, PRODUCT_ARCHIVED]} />);

    const archived = screen.getByLabelText(/Toggle Old retired product/);
    expect(archived).toBeChecked();

    fireEvent.click(archived);

    expect(productChanges).toHaveBeenLastCalledWith({ [PRODUCT_ARCHIVED.id]: false });
  });

  it("renders an empty-state message when there are no active products", () => {
    attachedQueryMock.mockReturnValue({ isLoading: false, data: [] });
    render(<GroupProductsEditor groupId={GROUP_ID} products={[]} />);
    expect(screen.getByText(/No active products yet/i)).toBeInTheDocument();
  });
});
