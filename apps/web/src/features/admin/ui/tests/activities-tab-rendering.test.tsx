// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  activity,
  LEAD_ID,
  OTHER_LEAD_ID,
  renderTab,
} from "../activities-table/activities-tab.fixtures";

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

const navigation = vi.hoisted(() => ({
  search: "",
  replace: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin",
  useRouter: () => ({ replace: navigation.replace }),
  useSearchParams: () => new URLSearchParams(navigation.search),
}));

describe("ActivitiesTab — rendering", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    navigation.search = "";
    navigation.replace.mockReset();
  });

  it.each([
    { leadIds: [], expectedLead: "No reporter" },
    { leadIds: [LEAD_ID], expectedLead: "Alice" },
    { leadIds: [LEAD_ID, OTHER_LEAD_ID], expectedLead: "Alice +1" },
    { leadIds: [LEAD_ID, OTHER_LEAD_ID, "third-lead"], expectedLead: "Alice +2" },
  ])(
    "lists each activity with its group, linked products and lead name ($expectedLead)",
    async ({ leadIds, expectedLead }) => {
      renderTab({ activities: [{ ...activity, leadIds }] });

      expect(await screen.findByText("Onboarding Revamp")).toBeInTheDocument();
      expect(screen.getByText(/Group: Platform/)).toBeInTheDocument();
      expect(screen.getByText(/Linked products: Checkout · Jira: ACME/)).toBeInTheDocument();
      expect(
        screen.getByTestId(leadIds.length === 0 ? "activity-no-lead" : "activity-leads"),
      ).toHaveTextContent(expectedLead);
    },
  );

  it("puts group and lead metadata under the title and actions on their own row", async () => {
    renderTab({
      activities: [{ ...activity, leadIds: [LEAD_ID, OTHER_LEAD_ID] }],
    });

    const title = await screen.findByText("Onboarding Revamp");
    const lead = screen.getByTestId("activity-leads");
    expect(title.parentElement).toContainElement(screen.getByText(/Group: Platform/));
    expect(title.parentElement).toContainElement(lead);
    const edit = screen.getByRole("button", { name: "Edit Onboarding Revamp" });
    expect(title.parentElement).not.toContainElement(edit);
    expect(edit.closest("div.flex-col")).toHaveClass("flex-col", "md:flex-row");
    expect(screen.queryByTestId("activity-no-lead")).not.toBeInTheDocument();
  });

  it("makes the missing-lead notice noticeable without alarming", async () => {
    renderTab({ activities: [{ ...activity, leadIds: [] }] });

    expect(await screen.findByTestId("activity-no-lead")).toHaveClass(
      "bg-[var(--color-status-at-risk-bg)]",
      "font-semibold",
    );
  });

  it("separates archived activities and offers a shared restore action", async () => {
    navigation.search = "activitiesArchive=all";
    renderTab({
      activities: [activity, { ...activity, id: "arch", archived: true }],
    });

    expect(await screen.findByText("Archived (1)")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Restore from archive: Onboarding Revamp" }),
    ).toBeInTheDocument();
  });

  it("shows progress on the restored activity only and sends once", async () => {
    navigation.search = "activitiesArchive=archived";
    const archived = { ...activity, archived: true };
    const { captured } = renderTab({
      activities: [archived, { ...archived, id: "other", name: "Other" }],
    });
    captured["projectActivity.archive"]?.mutationFn.mockReturnValue(new Promise(() => undefined));
    const restore = await screen.findByRole("button", {
      name: "Restore from archive: Onboarding Revamp",
    });

    await userEvent.dblClick(restore);

    await waitFor(() => {
      expect(restore).toHaveAttribute("aria-busy", "true");
    });
    const idle = screen.getByRole("button", { name: "Restore from archive: Other" });
    expect(idle).not.toHaveAttribute("aria-busy");
    expect(captured["projectActivity.archive"]?.mutationFn).toHaveBeenCalledTimes(1);
  });

  it.each([{ activities: [] }, { activities: [{ ...activity, archived: true }] }])(
    "shows the active empty state without a search even with archived rows",
    async ({ activities }) => {
      navigation.search = "activitiesArchive=all";
      renderTab({ activities });
      await screen.findByTestId("activities-table");
      if (activities.length > 0) await screen.findByText("Archived (1)");
      // openspec: list-empty-state-fidelity keeps the active message while
      // the archive shows its own rows.
      expect(screen.getByText("No active activities yet.")).toBeInTheDocument();
      expect(screen.queryByText("No activities match the search.")).not.toBeInTheDocument();
    },
  );

  it("shows the search empty state only for a nonblank filter", async () => {
    const user = userEvent.setup();
    renderTab();
    await screen.findByText("Onboarding Revamp");
    await user.type(screen.getByLabelText("Search activities"), "absent");
    expect(screen.getByText("No activities match the search.")).toBeInTheDocument();
  });

  it("lets accepted unbroken archived names wrap beside the restore action", async () => {
    navigation.search = "activitiesArchive=archived";
    const name = "x".repeat(200);
    renderTab({ activities: [{ ...activity, name, archived: true }] });
    expect(await screen.findByText(name)).toHaveClass("min-w-0", "break-words");
    expect(screen.getByRole("button", { name: `Restore from archive: ${name}` })).toBeEnabled();
  });

  it("restores and writes the search query in the page address", async () => {
    navigation.search = "tab=activities&activitiesSearch=Migration";
    renderTab({
      activities: [activity, { ...activity, id: "other", name: "Migration" }],
    });

    expect(await screen.findByText("Migration")).toBeInTheDocument();
    expect(screen.queryByText("Onboarding Revamp")).not.toBeInTheDocument();
    const search = screen.getByLabelText("Search activities");
    expect(search).toHaveValue("Migration");

    fireEvent.change(search, { target: { value: "Onboarding" } });

    expect(screen.getByText("Onboarding Revamp")).toBeInTheDocument();
    expect(screen.queryByText("Migration")).not.toBeInTheDocument();
    const call = navigation.replace.mock.calls.at(-1);
    const url = String(call?.[0]);
    expect(new URLSearchParams(url.slice("/admin?".length)).get("activitiesSearch")).toBe(
      "Onboarding",
    );
  });

  it("filters the list by name", async () => {
    const user = userEvent.setup();
    renderTab({
      activities: [activity, { ...activity, id: "other", name: "Migration" }],
    });

    await screen.findByText("Onboarding Revamp");
    await user.type(screen.getByLabelText("Search activities"), "migra");

    expect(screen.queryByText("Onboarding Revamp")).not.toBeInTheDocument();
    expect(screen.getByText("Migration")).toBeInTheDocument();
  });

  it.each(["cancel", "escape"] as const)(
    "returns focus to the row menu button after %s in the archive dialog",
    async (how) => {
      renderTab();
      const user = userEvent.setup();
      await screen.findByText("Onboarding Revamp");
      const trigger = screen.getByRole("button", {
        name: `More actions for ${activity.name}`,
      });
      await user.click(trigger);
      await user.click(screen.getByRole("menuitem", { name: "Archive" }));

      const dialog = await screen.findByRole("alertdialog");
      if (how === "cancel") {
        await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
      } else {
        fireEvent.keyDown(document, { key: "Escape" });
      }
      await waitFor(() => {
        expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
      });
      await waitFor(() => {
        expect(trigger).toHaveFocus();
      });
    },
  );

  // The activities archive is shown through the page
  // address, the same way the groups tab already filtered it.
  describe("archive scope in the page address", () => {
    function lastQuery(): URLSearchParams {
      const call = navigation.replace.mock.calls.at(-1);
      expect(call).toBeDefined();
      const url = String(call?.[0]);
      expect(url.startsWith("/admin?")).toBe(true);
      return new URLSearchParams(url.slice("/admin?".length));
    }

    function renderWithArchive(): void {
      renderTab({
        activities: [activity, { ...activity, id: "arch", name: "Legacy Rollout", archived: true }],
      });
    }

    it("keeps the archived list out of the default active view", async () => {
      renderWithArchive();

      expect(await screen.findByText("Onboarding Revamp")).toBeInTheDocument();
      expect(screen.queryByText("Archived (1)")).not.toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: /Restore from archive/ }),
      ).not.toBeInTheDocument();
    });

    it("opens the archive straight from a shared link", async () => {
      navigation.search = "tab=activities&activitiesArchive=archived";
      renderWithArchive();

      expect(await screen.findByText("Archived (1)")).toBeInTheDocument();
      expect(screen.getByText("Legacy Rollout")).toBeInTheDocument();
      expect(screen.queryByText("Onboarding Revamp")).not.toBeInTheDocument();
      expect(screen.queryByTestId("activities-table")).not.toBeInTheDocument();
      expect(screen.getByRole("combobox", { name: "Filter by archive status" })).toHaveValue(
        "archived",
      );
    });

    it("shows both lists only for the all scope", async () => {
      navigation.search = "tab=activities&activitiesArchive=all";
      renderWithArchive();

      expect(await screen.findByText("Archived (1)")).toBeInTheDocument();
      expect(screen.getByText("Onboarding Revamp")).toBeInTheDocument();
      expect(screen.getByText("Legacy Rollout")).toBeInTheDocument();
    });

    it("writes an archive scope change to the address and drops the default", async () => {
      const user = userEvent.setup();
      renderWithArchive();
      await screen.findByText("Onboarding Revamp");

      await user.selectOptions(
        screen.getByRole("combobox", { name: "Filter by archive status" }),
        "archived",
      );

      expect(await screen.findByText("Archived (1)")).toBeInTheDocument();
      expect(lastQuery().get("activitiesArchive")).toBe("archived");

      await user.selectOptions(
        screen.getByRole("combobox", { name: "Filter by archive status" }),
        "active",
      );
      // The scope is the only field set, so returning to the default clears
      // the query string entirely.
      expect(String(navigation.replace.mock.calls.at(-1)?.[0])).toBe("/admin");
    });

    it("ignores an unknown archive scope from the address", async () => {
      navigation.search = "tab=activities&activitiesArchive=trash";
      renderWithArchive();

      expect(await screen.findByText("Onboarding Revamp")).toBeInTheDocument();
      expect(screen.queryByText("Archived (1)")).not.toBeInTheDocument();
      expect(screen.getByRole("combobox", { name: "Filter by archive status" })).toHaveValue(
        "active",
      );
    });
  });
});
