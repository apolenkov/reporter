import { QueryClient } from "@tanstack/react-query";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { LeadOpenWorkHistoryOccurrence, ReportSectionReadModel } from "@weeklyreport/shared";
import { toast } from "sonner";
import { describe, expect, it, vi } from "vitest";

import { LeadForm } from "../lead-form-unfinished-save/lead-form";
import {
  chooseDirectMove,
  echoSaveDraft,
  itemPreview,
  openItemEditor,
  openMoveMenu,
  pollUntil,
  PREDECESSOR_REPORT_ID,
  PROJECT_ID,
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
  it("clears the carried marker alongside edited fields on the same save", async () => {
    const user = userEvent.setup();
    const saveDraft = vi.fn((input: unknown, current: ReportSectionReadModel) => {
      const draft = input as {
        readonly version: number;
        readonly items: ReportSectionReadModel["items"];
      };
      return Promise.resolve({
        ...current,
        version: draft.version + 1,
        items: draft.items,
      });
    });
    render(
      <Wrapper currentCarriedOver currentWorkflowStatus="planned" saveDraft={saveDraft}>
        <LeadForm reportId={REPORT_ID} mode="overview" />
      </Wrapper>,
    );

    expect(
      await screen.findByRole("button", {
        name: "Status not set",
      }),
    ).toBeVisible();
    await openItemEditor(user, "Current work");
    await user.click(screen.getByRole("button", { name: "In progress" }));
    await user.click(screen.getByRole("button", { name: "Save" }));

    await pollUntil(() => {
      expect(saveDraft).toHaveBeenCalledOnce();
    });
    const saved = (
      saveDraft.mock.calls[0]?.[0] as {
        readonly items: ReportSectionReadModel["items"];
      }
    ).items.find((item) => item.text === "Current work");
    expect(saved).toMatchObject({
      carriedOver: false,
      workflowStatus: "in_progress",
    });
  });

  it("confirms carried work from the status menu in the draft, with no editor", async () => {
    const user = userEvent.setup();
    const saveDraft = vi.fn();
    render(
      <Wrapper currentCarriedOver saveDraft={saveDraft}>
        <LeadForm reportId={REPORT_ID} mode="overview" />
      </Wrapper>,
    );

    await user.click(
      await screen.findByRole("button", {
        name: "Status not set",
      }),
    );
    await user.click(screen.getByRole("menuitem", { name: "In progress" }));

    // The draft takes the change at once (autosave persists it as for any
    // other draft edit); no editor opens and no Confirm button was needed.
    // The quick Done icon appears exactly when the carried marker is cleared.
    expect(
      await screen.findByRole("button", {
        name: "Mark done: Current work",
      }),
    ).toBeVisible();
    expect(screen.queryByRole("form", { name: "This week update for Payments" })).toBeNull();
  });

  it("sets a simple status in place and asks inline for a pause", async () => {
    const user = userEvent.setup();
    const saveDraft = vi.fn();
    render(
      <Wrapper saveDraft={saveDraft}>
        <LeadForm reportId={REPORT_ID} mode="overview" />
      </Wrapper>,
    );

    await user.click(
      await screen.findByRole("button", {
        name: "All statuses: Current work",
      }),
    );
    await user.click(screen.getByRole("menuitem", { name: "Paused…" }));
    // A pause asks only for its reason and does not change the draft yet.
    expect(
      await screen.findByRole("textbox", {
        name: "Paused reason — Current work",
      }),
    ).toBeVisible();
    expect(screen.queryByRole("form", { name: "This week update for Payments" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(
      await screen.findByRole("button", {
        name: "All statuses: Current work",
      }),
    ).toBeVisible();

    await user.click(
      screen.getByRole("button", {
        name: "All statuses: Current work",
      }),
    );
    await user.click(screen.getByRole("menuitem", { name: "Done" }));
    // Done is already set, so the icon itself now names the outcome to change.
    expect(
      await screen.findByRole("button", {
        name: "Choose outcome: Current work. Status: Done",
      }),
    ).toBeVisible();
    expect(screen.queryByRole("form", { name: "This week update for Payments" })).toBeNull();
  });

  it("keeps carried work unconfirmed when the editor is cancelled", async () => {
    const user = userEvent.setup();
    const saveDraft = vi.fn();
    render(
      <Wrapper currentCarriedOver saveDraft={saveDraft}>
        <LeadForm reportId={REPORT_ID} mode="overview" />
      </Wrapper>,
    );

    await openItemEditor(user, "Current work");
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(saveDraft).not.toHaveBeenCalled();
    // The marker is untouched, so the carried copy and confirm anchor remain.
    expect(
      screen.getByRole("button", {
        name: "Status not set",
      }),
    ).toBeVisible();
    expect(
      await screen.findByRole("button", {
        name: "Edit details: Current work",
      }),
    ).toHaveFocus();
  });

  it("opens a legacy derived Next item in the canonical editor before promotion", async () => {
    const user = userEvent.setup();
    const saveDraft = vi.fn();
    render(
      <Wrapper legacyNextText="Legacy next-week plan" saveDraft={saveDraft}>
        <LeadForm reportId={REPORT_ID} mode="overview" />
      </Wrapper>,
    );

    await user.click(
      within(await itemPreview("Legacy next-week plan")).getByRole("button", {
        name: /: Edit text, /,
      }),
    );
    expect(screen.getByRole("textbox", { name: "Step text" })).toHaveValue("Legacy next-week plan");
    await user.click(screen.getByRole("button", { name: "More details" }));
    expect(screen.getByRole("dialog", { name: /step/i })).toBeVisible();
    expect(saveDraft).not.toHaveBeenCalled();
  });

  it("confirms Move in place when the current item has a saved next step", async () => {
    const saveDraft = vi.fn((input: unknown, current: ReportSectionReadModel) => {
      const draft = input as {
        readonly version: number;
        readonly items: ReportSectionReadModel["items"];
      };
      return Promise.resolve({
        ...current,
        version: draft.version + 1,
        items: draft.items,
      });
    });
    const promotePlan = vi.fn();
    render(
      <Wrapper
        legacyNextText="Legacy next-week plan"
        currentCarriedOver
        promotePlan={promotePlan}
        saveDraft={saveDraft}
      >
        <LeadForm reportId={REPORT_ID} mode="overview" />
      </Wrapper>,
    );

    const move = await openMoveMenu("Current work", "next week");
    expect(move).not.toHaveAttribute("aria-disabled", "true");
    await userEvent.click(move);
    await pollUntil(() => {
      expect(saveDraft).toHaveBeenCalledOnce();
    });
    const saved = (
      saveDraft.mock.calls[0]?.[0] as {
        readonly items: ReportSectionReadModel["items"];
      }
    ).items.find((item) => item.text === "Current work");
    expect(saved).toMatchObject({
      type: "current",
      nextStepText: "Legacy next-week plan",
      carriedOver: false,
    });
    expect(toast.success).toHaveBeenCalledWith("Already planned for next week", expect.any(Object));
    expect(promotePlan).not.toHaveBeenCalled();
  });

  // Week moves from the menu apply directly in both directions, so both rows
  // reach the editor's Save through Edit details and its week radio instead.
  it.each([
    {
      initial: "Current work",
      target: "next" as const,
      open: async (user: ReturnType<typeof userEvent.setup>) => {
        await openItemEditor(user, "Current work");
        await user.click(screen.getByRole("radio", { name: "Next week" }));
      },
    },
    {
      initial: "Next work",
      target: "current" as const,
      open: async (user: ReturnType<typeof userEvent.setup>) => {
        await openItemEditor(user, "Next work");
        await user.click(screen.getByRole("radio", { name: "This week" }));
      },
    },
  ])(
    "retries an edited $target move from the latest draft without a duplicate",
    async ({ initial, target, open }) => {
      const user = userEvent.setup();
      let attempt = 0;
      const saveDraft = vi.fn((input: unknown, current: ReportSectionReadModel) => {
        attempt += 1;
        if (attempt === 1) return Promise.reject(new Error("move network failure"));
        const request = input as {
          readonly version: number;
          readonly items: ReportSectionReadModel["items"];
        };
        return Promise.resolve({
          ...current,
          version: request.version + 1,
          items: request.items,
        });
      });
      render(
        <Wrapper saveDraft={saveDraft}>
          <LeadForm reportId={REPORT_ID} mode="overview" />
        </Wrapper>,
      );

      await open(user);
      await user.click(
        within(screen.getByRole("form", { name: /week update for/ })).getByRole("button", {
          name: "Save",
        }),
      );
      expect(
        await screen.findByText("Save failed. Your update is still here; try saving again."),
      ).toBeVisible();
      const editedField = screen.getByRole("textbox", { name: /Description/ });
      await user.type(editedField, " after retry");
      await user.click(
        within(screen.getByRole("form", { name: /week update for/ })).getByRole("button", {
          name: "Save",
        }),
      );

      // The retry re-sends the identical request (same move, same identity);
      // the later typing is saved by its own Save without a duplicate.
      const savedItems = (call: number) =>
        (
          saveDraft.mock.calls[call]?.[0] as {
            readonly items: ReportSectionReadModel["items"];
          }
        ).items;
      await pollUntil(() => {
        expect(saveDraft).toHaveBeenCalledTimes(2);
      });
      const resent = savedItems(1).filter((item) => item.text === initial && item.type === target);
      expect(resent).toHaveLength(1);
      await screen.findByRole("textbox", { name: /Description/ });
      await user.click(
        within(screen.getByRole("form", { name: /week update for/ })).getByRole("button", {
          name: "Save",
        }),
      );
      await pollUntil(() => {
        expect(saveDraft).toHaveBeenCalledTimes(3);
      });
      const retryItems = savedItems(2);
      const moved = retryItems.filter(
        (item) => item.text === `${initial} after retry` && item.type === target,
      );
      expect(moved).toHaveLength(1);
      expect(retryItems.filter((item) => item.stableId === moved[0]?.stableId)).toHaveLength(1);
    },
  );

  it.each([
    ["in_progress", "In progress"],
    ["paused", "Paused"],
    ["postponed", "Postponed"],
  ] as const)(
    "keeps current status %s stored and hidden after moving directly to next week",
    async (status, statusLabel) => {
      const user = userEvent.setup();
      const saveDraft = echoSaveDraft();
      render(
        <Wrapper currentWorkflowStatus={status} saveDraft={saveDraft}>
          <LeadForm reportId={REPORT_ID} mode="overview" />
        </Wrapper>,
      );

      const { saved } = await chooseDirectMove("Current work", "next week", saveDraft);

      // The move is a placement change only: stored progress is not rewritten.
      expect(saved.find((item) => item.text === "Current work")).toMatchObject({
        type: "next",
        workflowStatus: status,
      });

      await openItemEditor(user, "Current work");
      expect(screen.getByRole("radio", { name: "Next week" })).toBeChecked();
      expect(screen.queryByRole("button", { name: statusLabel })).toBeNull();
    },
  );

  it.each([
    ["in_progress", "In progress"],
    ["paused", "Paused"],
    ["postponed", "Postponed"],
  ] as const)(
    "keeps next status %s selected while moving to this week",
    async (status, statusLabel) => {
      const user = userEvent.setup();
      render(
        <Wrapper nextWorkflowStatus={status}>
          <LeadForm reportId={REPORT_ID} mode="overview" />
        </Wrapper>,
      );

      // The menu move is direct; the status selection check lives in the
      // editor, reached through Edit details and its week radio.
      await openItemEditor(user, "Next work");
      await user.click(screen.getByRole("radio", { name: "This week" }));

      expect(screen.getByRole("button", { name: statusLabel })).toHaveAttribute(
        "aria-pressed",
        "true",
      );
    },
  );
});

it.each(["pending", "failed"] as const)(
  "isolates %s plan UI when switching to a warm report and retains A input",
  async (phase) => {
    const user = userEvent.setup();
    const reportB = "a0000000-0000-4000-8000-000000000060";
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const work: LeadOpenWorkHistoryOccurrence = {
      source: "published",
      reportId: PREDECESSOR_REPORT_ID,
      reportSectionId: "a0000000-0000-4000-8000-000000000062",
      periodStart: new Date("2026-07-06"),
      periodEnd: new Date("2026-07-12"),
      parent: { kind: "product", id: PROJECT_ID, name: "Payments" },
      item: {
        id: "a0000000-0000-4000-8000-000000000063",
        stableId: "a0000000-0000-4000-8000-000000000064",
        projectId: PROJECT_ID,
        activityId: null,
        type: "next",
        text: "Report scoped deferred work",
        tag: "delivery",
        workflowStatus: "postponed",
        carriedOver: false,
        pausedReason: null,
        stageNames: ["Development"],
      },
    };
    const warm = render(
      <Wrapper reportId={reportB} client={client} openWork={[work]}>
        <LeadForm reportId={reportB} mode="overview" />
      </Wrapper>,
    );
    await screen.findByRole("textbox", {
      name: "Add what happened — Payments, This week",
    });
    warm.unmount();
    const pending = Promise.withResolvers<unknown>();
    const resolvePlan = vi.fn(() =>
      phase === "failed" ? Promise.reject(new Error("Report A plan failed")) : pending.promise,
    );
    function RenderReport({ reportId }: { readonly reportId: string }) {
      return (
        <Wrapper
          reportId={reportId}
          client={client}
          openWork={[work]}
          resolvePlan={resolvePlan}
          inputProvider
        >
          <LeadForm reportId={reportId} mode="overview" />
        </Wrapper>
      );
    }
    const rendered = render(<RenderReport reportId={REPORT_ID} />);
    await user.click(await screen.findByRole("button", { name: /^Last week/ }));
    await user.click(
      await screen.findByRole("button", {
        name: /^Replan deferred work: Report scoped deferred work, /,
      }),
    );
    const form = screen.getByRole("form", { name: "Resolve plan" });
    await user.click(within(form).getByRole("button", { name: "Save outcome" }));
    await pollUntil(() => {
      expect(resolvePlan).toHaveBeenCalledOnce();
    });
    if (phase === "failed") await screen.findByText("Could not save. Try again.");
    rendered.rerender(<RenderReport reportId={reportB} />);
    await screen.findByRole("textbox", {
      name: "Add what happened — Payments, This week",
    });
    expect(screen.queryByText("Could not save. Try again.")).not.toBeInTheDocument();
    await user.click(await screen.findByRole("button", { name: /^Last week/ }));
    const bAction = screen.getByRole("button", {
      name: /^Replan deferred work: Report scoped deferred work, /,
    });
    expect(screen.getByTestId("overview-save-state")).not.toHaveTextContent("Saving plan outcome…");
    if (phase === "pending") {
      // B has a different physical section; A remains guarded by the adapter.
      expect(bAction).toBeEnabled();
      await act(async () => {
        pending.reject(new Error("Late Report A plan failed"));
        await pending.promise.catch(() => undefined);
      });
    }
    await vi.waitFor(
      () => {
        expect(bAction).toBeEnabled();
      },
      { timeout: 1000 },
    );
    expect(screen.queryByText("Could not save. Try again.")).not.toBeInTheDocument();
    await user.click(bAction);
    expect(screen.getByRole("form", { name: "Resolve plan" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save outcome" })).toBeEnabled();
    rendered.rerender(<RenderReport reportId={REPORT_ID} />);
    await screen.findByRole("form", { name: "Resolve plan" });
    expect(screen.getByRole("form", { name: "Resolve plan" })).toHaveTextContent(
      "Report scoped deferred work",
    );
    rendered.unmount();
    client.clear();
  },
);
