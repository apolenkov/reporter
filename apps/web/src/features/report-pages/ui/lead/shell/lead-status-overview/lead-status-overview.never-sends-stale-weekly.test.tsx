import { QueryClient } from "@tanstack/react-query";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReportSectionReadModel } from "@weeklyreport/shared";
import { describe, expect, it, vi } from "vitest";

import { LeadForm } from "../lead-form-unfinished-save/lead-form";
import {
  ACTIVITY_ID,
  itemPreview,
  openItemEditor,
  pollUntil,
  REPORT_ID,
  Wrapper,
} from "../tests/lead-status-overview.fixtures";

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), {
    error: vi.fn(),
    success: vi.fn(),
    info: vi.fn(),
  }),
}));
vi.mock("next/navigation", () => ({
  usePathname: () => `/reporter/report/${REPORT_ID}`,
  useRouter: () => ({ replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

describe("LeadForm Overview", () => {
  it("never sends stale weekly fields after a versioned refresh and saves the latest pair after Cancel/reopen", async () => {
    const user = userEvent.setup();
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const saveDraft = vi.fn((input: unknown, current: ReportSectionReadModel) => {
      const draft = input as {
        version: number;
        activityStatuses: readonly {
          activityId: string;
          titleOverride: string | null;
          note: string | null;
        }[];
      };
      return Promise.resolve({
        ...current,
        version: draft.version + 1,
        activities: current.activities.map((activity) => ({
          ...activity,
          ...draft.activityStatuses.find((row) => row.activityId === activity.activityId),
        })),
      });
    });
    render(
      <Wrapper client={client} withActivity saveDraft={saveDraft}>
        <LeadForm reportId={REPORT_ID} mode="overview" />
      </Wrapper>,
    );
    await user.click(await screen.findByTestId(`activity-fields-edit-${ACTIVITY_ID}`));
    const title = screen.getByTestId(`activity-title-${ACTIVITY_ID}`);
    await user.type(title, "  My pending title  ");
    const queryKey = [["leadForm", "byPeriod"], { reportId: REPORT_ID }];
    const loaded = client.getQueryData<{ section: ReportSectionReadModel }>(queryKey);
    if (!loaded) throw new Error("Expected a loaded section");
    expect(loaded.section.version).toBe(1);
    act(() => {
      client.setQueryData(queryKey, {
        ...loaded,
        section: {
          ...loaded.section,
          version: 2,
          activities: loaded.section.activities.map((activity) => ({
            ...activity,
            note: "Description saved in another tab",
          })),
        },
      });
    });
    expect(await screen.findByText("Description saved in another tab")).toBeVisible();
    const form = screen.getByRole("form", {
      name: "Weekly fields for Operational duty",
    });
    fireEvent.submit(form);
    // Wait beyond the canonical debounce so a stale patch cannot hide in its queue.
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 5500));
    });
    expect(saveDraft.mock.calls).toEqual([]);
    expect(title).toHaveValue("  My pending title  ");
    expect(within(form).getByLabelText("Description")).toHaveValue("Keep this description");
    expect(within(form).getByRole("alert")).toHaveTextContent(/changed|stale/i);
    expect(within(form).getByRole("button", { name: "Save weekly fields" })).toBeDisabled();
    expect(screen.getByTestId("overview-save-state")).toHaveTextContent(/unsaved change/i);
    expect(screen.getByRole("button", { name: "What to fix", hidden: true })).toHaveAttribute(
      "aria-disabled",
      "true",
    );

    await user.click(within(form).getByRole("button", { name: "Cancel" }));
    const editButton = screen.getByTestId(`activity-fields-edit-${ACTIVITY_ID}`);
    expect(editButton).toHaveFocus();
    expect(
      screen.queryByRole("form", {
        name: "Weekly fields for Operational duty",
      }),
    ).toBeNull();
    await user.click(editButton);
    expect(screen.getByTestId(`activity-title-${ACTIVITY_ID}`)).toHaveValue("");
    expect(screen.getByTestId(`activity-description-${ACTIVITY_ID}`)).toHaveValue(
      "Description saved in another tab",
    );
    expect(within(screen.getByRole("form")).queryByRole("alert")).toBeNull();
    await user.type(screen.getByTestId(`activity-title-${ACTIVITY_ID}`), "Fresh title");
    await user.click(screen.getByRole("button", { name: "Save weekly fields" }));
    await vi.waitFor(
      () => {
        expect(saveDraft).toHaveBeenCalledOnce();
      },
      {
        timeout: 10_000,
      },
    );
    expect(saveDraft.mock.calls[0]?.[0]).toMatchObject({
      reportSectionId: "10000000-0000-4000-8000-000000000002",
      version: 2,
      activityStatuses: [
        {
          activityId: ACTIVITY_ID,
          titleOverride: "Fresh title",
          note: "Description saved in another tab",
        },
      ],
    });
  }, 20_000);

  it("guards unsaved Activity weekly fields until they are cancelled", async () => {
    const user = userEvent.setup();
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    render(
      <Wrapper withActivity>
        <LeadForm reportId={REPORT_ID} mode="overview" />
      </Wrapper>,
    );

    expect(screen.queryByTestId(`activity-title-${ACTIVITY_ID}`)).toBeNull();
    const editButton = await screen.findByTestId(`activity-fields-edit-${ACTIVITY_ID}`);
    await user.click(editButton);
    const title = await screen.findByTestId(`activity-title-${ACTIVITY_ID}`);
    await user.type(title, "Unsaved weekly title");

    expect(screen.getByTestId("overview-save-state")).toHaveTextContent(/unsaved change/i);
    expect(screen.queryByText("Autosaved")).toBeNull();
    expect(screen.getByRole("button", { name: "What to fix", hidden: true })).toHaveAttribute(
      "aria-disabled",
      "true",
    );

    const slideLinks = screen.getAllByRole("link", { name: "Slides" });
    expect(slideLinks.length).toBeGreaterThan(0);
    const slidesLink = slideLinks[0];
    if (!slidesLink) throw new Error("Expected a Slides link");
    await user.click(slidesLink);
    expect(confirm).not.toHaveBeenCalled();
    const dialog = await screen.findByRole("alertdialog", { name: "Leave without saving?" });
    expect(dialog).toBeVisible();
    expect(title).toHaveValue("Unsaved weekly title");
    await user.click(within(dialog).getByRole("button", { name: "Stay" }));
    await vi.waitFor(() => {
      expect(screen.queryByRole("alertdialog")).toBeNull();
    });

    await user.click(screen.getByTestId(`activity-fields-cancel-${ACTIVITY_ID}`));
    expect(screen.getByTestId(`activity-fields-edit-${ACTIVITY_ID}`)).toHaveFocus();
    expect(screen.getByTestId("overview-save-state")).toHaveTextContent("All changes saved");
    // The fix list lives on the Review step only; the writing step stays clean.
    expect(screen.queryByTestId("lead-submit-readiness")).toBeNull();
    const unload = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(unload);
    expect(unload.defaultPrevented).toBe(false);
  });

  it.each([
    ["Current work", "Updated current work"],
    ["Next work", "Updated next work"],
  ])(
    "edits %s through the canonical details form using the live draft",
    async (initial, updated) => {
      const user = userEvent.setup();
      render(
        <Wrapper>
          <LeadForm reportId={REPORT_ID} mode="overview" />
        </Wrapper>,
      );

      await openItemEditor(user, initial);
      const description = screen.getByLabelText(/Description \*/i);
      await user.clear(description);
      await user.type(description, updated);
      expect(screen.getByRole("dialog")).toContainElement(description);
      await user.click(screen.getByRole("button", { name: "Save" }));

      expect(await screen.findByText(updated)).toBeInTheDocument();
      expect(
        await screen.findByRole("button", {
          name: `Edit details: ${updated}`,
        }),
      ).toHaveFocus();
      // The fix list lives on the Review step only; the writing step stays clean.
      expect(screen.queryByTestId("lead-submit-readiness")).toBeNull();
      expect(
        screen.queryByText("Save or discard the open changes to edit another item."),
      ).toBeNull();
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(screen.getByTestId("overview-save-state")).toHaveTextContent(
        /unsaved change|Saving…|All changes saved/,
      );
    },
  );

  it("keeps Cancel reachable and fields locked while an update save is in flight", async () => {
    const user = userEvent.setup();
    let releaseSave: (() => void) | undefined;
    const saveDraft = vi.fn(
      (input: unknown, current: ReportSectionReadModel) =>
        new Promise<ReportSectionReadModel>((resolve) => {
          releaseSave = () => {
            const draft = input as {
              readonly version: number;
              readonly items: ReportSectionReadModel["items"];
            };
            resolve({
              ...current,
              version: draft.version + 1,
              items: draft.items,
            });
          };
        }),
    );
    render(
      <Wrapper saveDraft={saveDraft}>
        <LeadForm reportId={REPORT_ID} mode="overview" />
      </Wrapper>,
    );

    await openItemEditor(user, "Current work");
    const editor = await screen.findByRole("form", {
      name: "This week update for Payments",
    });
    const description = within(editor).getByRole("textbox", {
      name: /Description/,
    });
    await user.type(description, " — in-flight edit");
    await user.click(within(editor).getByRole("button", { name: "Save" }));
    await pollUntil(() => {
      expect(saveDraft).toHaveBeenCalledOnce();
    });
    // In-flight window: the editable fields stay locked…
    await pollUntil(() => {
      expect(description).toBeDisabled();
    });
    expect(within(editor).getByRole("button", { name: "Save" })).toBeDisabled();
    // …but Cancel is never trapped behind the save.
    const cancel = within(editor).getByRole("button", { name: "Cancel" });
    expect(cancel).toBeEnabled();
    // Escape routes through the same requestClose as Cancel: the dirty draft
    // asks for confirmation instead of silently discarding the pending save.
    fireEvent.keyDown(editor, { key: "Escape" });
    const discardPrompt = await screen.findByRole("alertdialog", {
      name: "Discard changes?",
    });
    await user.click(within(discardPrompt).getByRole("button", { name: "Keep editing" }));
    expect(screen.queryByRole("alertdialog", { name: "Discard changes?" })).toBeNull();
    // Keep editing returns to the still-pending save: fields stay locked with
    // the dirty input, and Cancel remains reachable.
    expect(description).toBeDisabled();
    expect(description).toHaveValue("Current work — in-flight edit");
    expect(within(editor).getByRole("button", { name: "Save" })).toBeDisabled();
    expect(cancel).toBeEnabled();
    // Cancel hits the same requestClose: the dirty draft is asked about again,
    // and Discard closes the editor without waiting for the paused save.
    await user.click(cancel);
    await user.click(
      within(await screen.findByRole("alertdialog", { name: "Discard changes?" })).getByRole(
        "button",
        { name: "Discard" },
      ),
    );
    expect(
      screen.queryByRole("form", {
        name: "This week update for Payments",
      }),
    ).toBeNull();
    // No cancellation guarantee: the in-flight save still lands once it
    // resolves, and the discard writes no second draft of its own.
    releaseSave?.();
    await pollUntil(() => {
      expect(screen.getByTestId("overview-save-state")).toHaveTextContent("All changes saved");
    });
    expect(saveDraft).toHaveBeenCalledOnce();
    await itemPreview("Current work — in-flight edit");
  });

  it("restores focus and report actions after cancelling the inline edit", async () => {
    const user = userEvent.setup();
    render(
      <Wrapper>
        <LeadForm reportId={REPORT_ID} mode="overview" />
      </Wrapper>,
    );
    await openItemEditor(user, "Current work");
    await user.type(screen.getByLabelText(/Description \*/i), " unsaved");
    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("button", { name: "Discard" }));
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(
      screen.getByRole("button", {
        name: "Edit details: Current work",
      }),
    ).toHaveFocus();
    expect(screen.getByTestId("overview-save-state")).toHaveTextContent("All changes saved");
  });

  it("waits for the exact persisted restoration before closing a failed edit", async () => {
    const user = userEvent.setup();
    let acknowledgeRestore: (() => void) | undefined;
    const restoreAck = new Promise<void>((resolve) => {
      acknowledgeRestore = resolve;
    });
    const saveDraft = vi.fn(async (input: unknown, current: ReportSectionReadModel) => {
      if (saveDraft.mock.calls.length === 1) throw new Error("failed before commit");
      // Call 2 re-sends the original request verbatim; call 3 is the
      // compensating restoration against the settled state.
      if (saveDraft.mock.calls.length >= 3) await restoreAck;
      const draft = input as {
        version: number;
        items: ReportSectionReadModel["items"];
      };
      expect(draft.version).toBe(current.version);
      return { ...current, version: current.version + 1, items: draft.items };
    });
    render(
      <Wrapper saveDraft={saveDraft}>
        <LeadForm reportId={REPORT_ID} mode="overview" />
      </Wrapper>,
    );
    await openItemEditor(user, "Current work");
    const description = screen.getByRole("textbox", { name: /Description/ });
    await user.clear(description);
    await user.type(description, "Detached failed text");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByText("Save failed. Your update is still here; try saving again.");
    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("button", { name: "Discard" }));
    await vi.waitFor(
      () => {
        expect(saveDraft).toHaveBeenCalledTimes(3);
      },
      {
        timeout: 1000,
      },
    );
    expect(screen.getByLabelText(/Description \*/)).toHaveValue("Detached failed text");
    const editingForm = screen.getByLabelText(/Description \*/).closest("form");
    if (!editingForm) throw new Error("Expected the retained editor");
    expect(within(editingForm).getByText("Save").closest("button")).toBeDisabled();
    await act(async () => {
      acknowledgeRestore?.();
      await restoreAck;
    });
    await pollUntil(() => {
      expect(screen.queryByRole("textbox", { name: /Description/ })).toBeNull();
    });
    expect(
      screen.getByRole("button", {
        name: "Current work: Edit text, This week",
      }),
    ).toBeInTheDocument();
    expect(saveDraft).toHaveBeenCalledTimes(3);
  });

  it("sends the restored item text, not the abandoned text, when a failed edit is discarded", async () => {
    const user = userEvent.setup();
    const saveDraft = vi.fn((input: unknown, current: ReportSectionReadModel) => {
      if (saveDraft.mock.calls.length === 1)
        return Promise.reject(new Error("failed before commit"));
      const draft = input as { items: ReportSectionReadModel["items"] };
      return Promise.resolve({
        ...current,
        version: current.version + 1,
        items: draft.items,
      });
    });
    render(
      <Wrapper saveDraft={saveDraft}>
        <LeadForm reportId={REPORT_ID} mode="overview" />
      </Wrapper>,
    );
    await openItemEditor(user, "Current work");
    const description = screen.getByRole("textbox", { name: /Description/ });
    await user.clear(description);
    await user.type(description, "Detached failed text");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByText("Save failed. Your update is still here; try saving again.");
    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("button", { name: "Discard" }));
    await vi.waitFor(
      () => {
        expect(saveDraft).toHaveBeenCalledTimes(3);
      },
      {
        timeout: 1000,
      },
    );
    const restoredTexts = JSON.stringify(saveDraft.mock.calls[2]?.[0]);
    expect(restoredTexts).toContain("Current work");
    expect(restoredTexts).not.toContain("Detached failed text");
  });
});
