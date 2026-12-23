import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";

import { expectDefined } from "../../../test-utils/expect-defined.js";
import type { AdminGroupView } from "../model/admin-types/admin-types";
import {
  activity,
  ACTIVITY_ID,
  group,
  GROUP_ID,
  LEAD_ID,
  otherGroup,
  PRODUCT_ID,
  renderTab,
} from "./activities-table/activities-tab.fixtures";

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({
    back: () => undefined,
    forward: () => undefined,
    refresh: () => undefined,
    replace: () => undefined,
    push: () => undefined,
    prefetch: () => undefined,
  }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

vi.mock("../../../shared/ui/dialogs/confirm-delete-dialog", () => ({
  ConfirmDeleteDialog: ({
    open,
    title,
    onConfirm,
  }: {
    readonly open: boolean;
    readonly title: string;
    readonly onConfirm: () => void;
  }) =>
    open ? (
      <div data-testid="confirm-archive-dialog">
        <span>{title}</span>
        <button type="button" onClick={onConfirm}>
          Confirm archive
        </button>
      </div>
    ) : null,
}));

describe("ActivitiesTab — create", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("sends the typed name, picked group, linked products and split Jira accounts", async () => {
    const user = userEvent.setup();
    const { captured } = renderTab();

    await screen.findByText("Onboarding Revamp");
    await user.click(screen.getByRole("button", { name: "Add activity" }));

    await user.type(screen.getByLabelText("Activity Name"), "Compliance Audit");
    await user.selectOptions(screen.getByLabelText("Reporting Group"), GROUP_ID);
    await user.click(screen.getByLabelText("Link Checkout"));
    await user.type(screen.getByLabelText("Jira Accounts"), " ACME , PLAT ,");

    await user.click(screen.getByRole("button", { name: "Add activity" }));

    await waitFor(() => {
      expect(captured["projectActivity.create"]?.calls).toEqual([
        {
          name: "Compliance Audit",
          groupId: GROUP_ID,
          linkedProductIds: [PRODUCT_ID],
          jiraAccounts: ["ACME", "PLAT"],
        },
      ]);
    });
  });

  it("names the missing fields on Save and focuses the first one", async () => {
    const user = userEvent.setup();
    const { captured } = renderTab();

    await screen.findByText("Onboarding Revamp");
    await user.click(screen.getByRole("button", { name: "Add activity" }));

    const save = screen.getByRole("button", { name: "Add activity" });
    // No silent preselection of the first group; both fields are explicit.
    const name = screen.getByLabelText("Activity Name");
    const group = screen.getByLabelText("Reporting Group");
    expect(name).not.toHaveAttribute("aria-invalid");

    await user.click(save);
    expect(name).toHaveFocus();
    expect(name).toHaveAccessibleDescription("Fill in this field.");
    expect(group).toHaveAttribute("aria-invalid", "true");

    await user.type(name, "X");
    expect(name).not.toHaveAttribute("aria-invalid");
    await user.click(save);
    expect(group).toHaveFocus();
    expect(captured["projectActivity.create"]?.mutationFn).not.toHaveBeenCalled();

    await user.selectOptions(group, GROUP_ID);
    await user.click(save);
    await waitFor(() =>
      expect(captured["projectActivity.create"]?.mutationFn).toHaveBeenCalledOnce(),
    );
  });

  it("keeps the dialog open on Escape and backdrop click while Save is pending", async () => {
    const user = userEvent.setup();
    const { captured } = renderTab({ activities: [] });
    captured["projectActivity.create"]?.mutationFn.mockReturnValue(
      new Promise<never>(() => undefined),
    );

    await screen.findByRole("button", { name: "Add activity" });
    await user.click(screen.getByRole("button", { name: "Add activity" }));
    await user.type(screen.getByLabelText("Activity Name"), "Audit");
    await user.selectOptions(screen.getByLabelText("Reporting Group"), GROUP_ID);
    await user.click(screen.getByRole("button", { name: "Add activity" }));

    await screen.findByRole("button", { name: "Saving…" });
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    await user.click(screen.getByTestId("crud-sheet"));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("locks the submitted draft while pending and unlocks it unchanged after failure", async () => {
    const deferred = Promise.withResolvers<unknown>();
    const { captured } = renderTab({ activities: [] });
    const create = expectDefined(captured["projectActivity.create"]);
    create.mutationFn.mockReturnValue(deferred.promise);
    const user = userEvent.setup();

    await screen.findByRole("button", { name: "Add activity" });
    await user.click(screen.getByRole("button", { name: "Add activity" }));
    const name = screen.getByLabelText("Activity Name");
    await user.type(name, "Audit");
    await user.selectOptions(screen.getByLabelText("Reporting Group"), GROUP_ID);
    await user.click(screen.getByRole("button", { name: "Add activity" }));

    await screen.findByRole("button", { name: "Saving…" });
    expect(name).toBeDisabled();
    await user.click(name);
    await user.keyboard("Unsent replacement");
    expect(name).toHaveValue("Audit");
    expect(create.calls[0]).toMatchObject({ name: "Audit" });

    act(() => deferred.reject(new Error("save failed")));
    await waitFor(() => expect(name).toBeEnabled());
    expect(name).toHaveValue("Audit");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });
});

describe("ActivitiesTab — edit", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("shows a known group-move refusal at the reporting group field", async () => {
    document.cookie = "NEXT_LOCALE=en";
    onTestFinished(() => {
      document.cookie = "NEXT_LOCALE=; max-age=0";
    });
    const user = userEvent.setup();
    const { captured } = renderTab();
    const update = expectDefined(captured["projectActivity.update"]);
    update.mutationFn.mockRejectedValueOnce(
      new Error("Detach all leads before moving the activity to another group."),
    );

    await screen.findByText("Onboarding Revamp");
    await user.click(screen.getByRole("button", { name: "Edit Onboarding Revamp" }));
    const group = screen.getByLabelText("Reporting Group");
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() => expect(group).toHaveAttribute("aria-invalid", "true"));
    expect(group).toHaveAttribute("aria-describedby", "activity-group-error");
    expect(group).toHaveAccessibleDescription(
      "Detach all leads before moving the activity to another group.",
    );
    expect(screen.getAllByRole("alert")).toHaveLength(1);
  });

  it("prefills the dialog and sends the activity id with the changed fields", async () => {
    const user = userEvent.setup();
    const { captured } = renderTab();

    await screen.findByText("Onboarding Revamp");
    await user.click(screen.getByRole("button", { name: "Edit Onboarding Revamp" }));

    expect(screen.getByLabelText("Activity Name")).toHaveValue("Onboarding Revamp");
    expect(screen.getByLabelText("Link Checkout")).toBeChecked();

    // Clearing every product link must reconcile to an empty set, not a no-op.
    await user.click(screen.getByLabelText("Link Checkout"));
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() => {
      expect(captured["projectActivity.update"]?.calls).toEqual([
        {
          id: ACTIVITY_ID,
          name: "Onboarding Revamp",
          groupId: GROUP_ID,
          linkedProductIds: [],
          jiraAccounts: ["ACME"],
        },
      ]);
    });
  });

  it("locks the group picker while leads are attached", async () => {
    const user = userEvent.setup();
    renderTab({ activities: [{ ...activity, leadIds: [LEAD_ID] }] });

    await screen.findByText("Onboarding Revamp");
    await user.click(screen.getByRole("button", { name: "Edit Onboarding Revamp" }));

    expect(screen.getByLabelText("Reporting Group")).toBeDisabled();
    expect(
      screen.getByText("Detach all reporters before moving the activity to another group."),
    ).toBeInTheDocument();
  });

  it("leaves the group picker editable when no lead is attached", async () => {
    const user = userEvent.setup();
    renderTab();

    await screen.findByText("Onboarding Revamp");
    await user.click(screen.getByRole("button", { name: "Edit Onboarding Revamp" }));

    expect(screen.getByLabelText("Reporting Group")).toBeEnabled();
  });

  it("retains an archived current group as a disabled option", async () => {
    const user = userEvent.setup();
    const archivedGroup: AdminGroupView = {
      ...group,
      id: "77777777-7777-4777-8777-777777777777",
      name: "Legacy",
      archived: true,
    };
    const archivedActivity = { ...activity, groupId: archivedGroup.id };
    const { captured } = renderTab({
      activities: [archivedActivity],
      groups: [group, otherGroup, archivedGroup],
    });

    await screen.findByText("Onboarding Revamp");
    await user.click(screen.getByRole("button", { name: "Edit Onboarding Revamp" }));

    const groupSelect = screen.getByLabelText("Reporting Group");
    expect(groupSelect).toHaveValue(archivedGroup.id);
    expect(
      within(groupSelect).getByRole("option", {
        name: `${archivedGroup.name} (archived)`,
      }),
    ).toBeDisabled();

    await user.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() => {
      expect(captured["projectActivity.update"]?.calls).toEqual([
        {
          id: ACTIVITY_ID,
          name: "Onboarding Revamp",
          groupId: archivedGroup.id,
          linkedProductIds: [PRODUCT_ID],
          jiraAccounts: ["ACME"],
        },
      ]);
    });
  });
});

describe("ActivitiesTab — focus management", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("focuses the name field on open and restores the trigger after Escape", async () => {
    const user = userEvent.setup();
    renderTab();
    const addButton = await screen.findByRole("button", {
      name: "Add activity",
    });
    addButton.focus();

    await user.click(addButton);
    expect(screen.getByLabelText("Activity Name")).toHaveFocus();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await waitFor(() => expect(addButton).toHaveFocus());
  });
});

describe("ActivitiesTab — archive and restore", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("archives only after the confirmation is accepted", async () => {
    const user = userEvent.setup();
    const { captured } = renderTab();

    await screen.findByText("Onboarding Revamp");
    await user.click(screen.getByRole("button", { name: "More actions for Onboarding Revamp" }));
    await user.click(screen.getByRole("menuitem", { name: "Archive" }));

    expect(captured["projectActivity.archive"]?.calls).toEqual([]);

    await user.click(screen.getByRole("button", { name: "Confirm archive" }));

    await waitFor(() => {
      expect(captured["projectActivity.archive"]?.calls).toEqual([
        { id: ACTIVITY_ID, archived: true },
      ]);
    });
  });

  it("restores an archived activity through the same mutation", async () => {
    const user = userEvent.setup();
    const { captured } = renderTab({
      activities: [{ ...activity, archived: true }],
    });

    await user.click(
      await screen.findByRole("button", {
        name: "Restore from archive: Onboarding Revamp",
      }),
    );

    await waitFor(() => {
      expect(captured["projectActivity.archive"]?.calls).toEqual([
        { id: ACTIVITY_ID, archived: false },
      ]);
    });
  });
});

describe("ActivitiesTab — lead attachment", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  async function expandLeadEditor(user: ReturnType<typeof userEvent.setup>) {
    await user.click(
      await screen.findByRole("button", {
        name: "Expand reporter attachments for Onboarding Revamp",
      }),
    );
  }

  it("links the activity disclosure to its labelled lead region", async () => {
    renderTab();

    const toggle = await screen.findByRole("button", {
      name: "Expand reporter attachments for Onboarding Revamp",
    });
    const panelId = toggle.getAttribute("aria-controls");
    expect(panelId).toBeTruthy();
    const panel = document.getElementById(panelId ?? "");
    expect(panel).toHaveAttribute("role", "region");
    expect(panel).toHaveAttribute("aria-labelledby", toggle.id);
    expect(panel).toHaveAttribute("aria-hidden", "true");
  });

  it("attaches a same-group lead", async () => {
    const user = userEvent.setup();
    const { captured } = renderTab();

    await expandLeadEditor(user);
    expect(screen.getByText("Alice L.")).toBeInTheDocument();
    expect(screen.getByText("Bob L.")).toBeInTheDocument();
    await user.click(screen.getByLabelText("Toggle Alice L. on Onboarding Revamp"));

    await waitFor(() => {
      expect(captured["projectActivity.attachLead"]?.calls).toEqual([
        { activityId: ACTIVITY_ID, leadId: LEAD_ID },
      ]);
    });
  });

  it("detaches an already-attached lead", async () => {
    const user = userEvent.setup();
    const { captured } = renderTab({
      activities: [{ ...activity, leadIds: [LEAD_ID] }],
    });

    await expandLeadEditor(user);
    const checkbox = screen.getByLabelText("Toggle Alice L. on Onboarding Revamp");
    expect(checkbox).toBeChecked();

    await user.click(checkbox);

    await waitFor(() => {
      expect(captured["projectActivity.detachLead"]?.calls).toEqual([
        { activityId: ACTIVITY_ID, leadId: LEAD_ID },
      ]);
    });
  });

  it("locks a lead from another reporting group and explains why", async () => {
    const user = userEvent.setup();
    const { captured } = renderTab();

    await expandLeadEditor(user);

    const locked = screen.getByLabelText("Toggle Bob L. on Onboarding Revamp");
    expect(locked).toBeDisabled();
    expect(screen.getByText("Belongs to Data")).toBeInTheDocument();
    expect(captured["projectActivity.attachLead"]?.calls).toEqual([]);
  });
});
