import { QueryClient } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { LeadOpenWorkHistoryOccurrence, ReportSectionReadModel } from "@weeklyreport/shared";
import { describe, expect, it, vi } from "vitest";

import { LeadForm } from "../lead-form-unfinished-save/lead-form";
import { answerField } from "../tests/guided-carry.fixtures";
import {
  chooseUpdateProgress,
  itemPreview,
  pollUntil,
  PROJECT_ID,
  REPORT_ID,
  SECOND_PROJECT_ID,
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
  it("keeps both week placeholders until the draft arrives after its summary", async () => {
    const draft = Promise.withResolvers<undefined>();
    const client = new QueryClient();
    render(
      <Wrapper client={client} waitForForm={draft.promise}>
        <LeadForm reportId={REPORT_ID} mode="overview" />
      </Wrapper>,
    );
    await waitFor(() => {
      expect(
        client.getQueriesData({
          queryKey: [["leadForm", "statusOverview"]],
          type: "active",
        })[0]?.[1],
      ).toBeDefined();
    });
    expect(screen.getAllByTestId("lead-skeleton-week")).toHaveLength(2);
    expect(screen.queryByTestId("lead-status-overview-page")).toBeNull();
    draft.resolve(undefined);
    expect(await screen.findByTestId("lead-status-overview-page")).toBeVisible();
    expect(screen.queryByTestId("lead-form-skeleton")).toBeNull();
  });

  it("confirms carried work under a covering risk without changing its status or opening an editor", async () => {
    const user = userEvent.setup();
    render(
      <Wrapper coveringRisk currentCarriedOver>
        <LeadForm reportId={REPORT_ID} mode="overview" />
      </Wrapper>,
    );
    await user.click(
      await screen.findByRole("button", {
        name: "Carried status unconfirmed",
      }),
    );
    expect(screen.getByRole("menu")).toHaveAccessibleDescription(
      "Set by risk: Access unavailable — edit the risk in its card",
    );
    expect(screen.getByRole("menuitem", { name: "Done" })).toHaveAttribute("aria-disabled", "true");
    await user.click(screen.getByRole("menuitem", { name: "In progress" }));
    expect(
      await screen.findByRole("button", {
        name: "All statuses: Current work",
      }),
    ).toHaveAccessibleDescription(/^In progress/);
    expect(screen.queryByRole("textbox", { name: /Description/ })).toBeNull();
    await user.click(
      screen.getByRole("button", {
        name: "All statuses: Current work",
      }),
    );
    expect(screen.getByRole("menuitem", { name: "In progress" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
  });

  it("pauses from the status menu with two clicks, text and Enter", async () => {
    const user = userEvent.setup();
    render(
      <Wrapper>
        <LeadForm reportId={REPORT_ID} mode="overview" />
      </Wrapper>,
    );
    await user.click(
      await screen.findByRole("button", {
        name: "All statuses: Current work",
      }),
    );
    await user.click(screen.getByRole("menuitem", { name: "Paused…" }));
    const reason = screen.getByRole("textbox", {
      name: "Paused reason — Current work",
    });
    await pollUntil(() => {
      expect(reason).toHaveFocus();
    });
    expect(screen.queryByRole("textbox", { name: /Description/ })).toBeNull();
    await user.keyboard("Waiting for access{Enter}");
    expect(
      await screen.findByRole("button", {
        name: "All statuses: Current work",
      }),
    ).toBeVisible();
    await pollUntil(() => {
      expect(
        screen.getByRole("button", {
          name: "All statuses: Current work",
        }),
      ).toHaveAccessibleDescription(/^Paused/);
    });
    await user.click(screen.getByRole("button", { name: "All statuses: Current work" }));
    expect(screen.getByRole("menuitem", { name: "Paused…" })).toHaveAttribute(
      "aria-current",
      "true",
    );
  });

  it("clears a linked next step inline when choosing Done", async () => {
    const user = userEvent.setup();
    render(
      <Wrapper legacyNextText="Verify production">
        <LeadForm reportId={REPORT_ID} mode="overview" />
      </Wrapper>,
    );
    await user.click(
      await screen.findByRole("button", {
        name: "All statuses: Current work",
      }),
    );
    await user.click(screen.getByRole("menuitem", { name: "Done" }));
    expect(screen.getByTestId("overview-status-next-step")).toBeVisible();
    expect(screen.queryByRole("textbox", { name: /Description/ })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Clear and mark done" }));
    expect(
      await screen.findByRole("button", {
        name: "All statuses: Current work",
      }),
    ).toHaveAccessibleDescription(/^Done/);
    expect(screen.queryByText("Verify production")).toBeNull();
    expect(screen.queryByText(/Cancel, then choose/)).toBeNull();
  });
  it("keeps one completion action and one autosave indicator with the summary on Review", async () => {
    render(
      <Wrapper>
        <LeadForm reportId={REPORT_ID} mode="overview" />
      </Wrapper>,
    );
    expect(screen.queryByTestId("lead-submit-readiness")).toBeNull();
    await userEvent.click(await screen.findByRole("button", { name: "Review" }));
    await screen.findByTestId("lead-submit-readiness");
    expect(screen.getAllByRole("button", { name: "What to fix" })).toHaveLength(1);
    expect(screen.queryByText("Autosaved")).toBeNull();
    expect(screen.queryByText("Draft is saved.")).toBeNull();
    expect(screen.getByTestId("overview-save-state")).toHaveTextContent("All changes saved");
    expect(
      screen.getByTestId("lead-status-overview-page").parentElement?.parentElement,
    ).toHaveAttribute("data-testid", "lead-completion-layout");
    expect(screen.getByTestId("lead-completion-layout")).toHaveClass("lead-completion-layout");
    expect(screen.getByTestId("lead-completion-scrollport")).toHaveClass(
      "lead-completion-scrollport",
    );
  });

  it("jumps from the pending-review action to the first carried work", async () => {
    render(
      <Wrapper currentCarriedOver>
        <LeadForm reportId={REPORT_ID} mode="overview" />
      </Wrapper>,
    );
    // The fix list lives on the Review step only, so the walk opens it first.
    await userEvent.click(await screen.findByRole("button", { name: "Review" }));
    const action = await screen.findByRole("button", {
      name: "Review status of carried-over work “Current work” in the editor",
    });
    await userEvent.click(action);
    const dialog = await screen.findByRole("dialog", { name: "Item" });
    const field = within(dialog).getByRole("textbox", { name: /^Description/ });
    expect(field).toHaveValue("Current work");
    expect(field).toHaveFocus();
  });
  it("puts changes-requested feedback first below the header and focuses the actual record", async () => {
    const user = userEvent.setup();
    render(
      <Wrapper reviewerFeedback>
        <LeadForm reportId={REPORT_ID} mode="overview" />
      </Wrapper>,
    );
    const feedback = await screen.findByTestId("lead-review-feedback");
    expect(screen.getAllByTestId("lead-review-feedback")).toHaveLength(1);
    expect(feedback).toHaveTextContent("Clarify the delivery outcome.");
    expect(within(feedback).getByRole("link", { name: "Go to the note" })).toHaveAttribute(
      "href",
      expect.stringContaining("#review-record:item:"),
    );
    expect(feedback.previousElementSibling).toHaveAttribute(
      "data-layout-key",
      "lead-report-header",
    );
    // The fix list no longer trails the writing cards; it lives on Review only.
    expect(document.getElementById("overview-readiness")).toBeNull();
    const link = within(feedback).getByRole("link", { name: "Current work" });
    const preview = await itemPreview("Current work");
    expect(link).toHaveAttribute("href", `#${preview.id}`);
    await user.click(link);
    expect(await screen.findByRole("dialog", { name: "Discussion" })).toBeVisible();
  });

  it("keeps an authoritative prior-only row informational with only the verdict rail", async () => {
    const predecessorItem: ReportSectionReadModel["items"][number] = {
      id: "a0000000-0000-4000-8000-000000000034",
      stableId: "a0000000-0000-4000-8000-000000000035",
      projectId: PROJECT_ID,
      activityId: null,
      type: "next",
      text: "Resolve this prior plan",
      tag: "delivery",
      workflowStatus: "planned",
      carriedOver: false,
      stageNames: ["Development"],
    };
    render(
      <Wrapper predecessorItem={predecessorItem}>
        <LeadForm reportId={REPORT_ID} mode="overview" />
      </Wrapper>,
    );

    await screen.findByText("Resolve this prior plan");
    const preview = await itemPreview("Resolve this prior plan");
    // Previously planned stays read-only: no progress, edit or move controls on
    // the row — only the verdict rail (which writes the selected week).
    // Replanning lives in the earlier open work register, not beside the rail.
    expect(within(preview).queryByRole("button", { name: /^Plan this work/ })).toBeNull();
    expect(
      within(preview).queryByRole("button", {
        name: /Status of|Edit item/,
      }),
    ).toBeNull();
    expect(within(preview).queryByRole("button", { name: /Update status/ })).toBeNull();
    expect(within(preview).queryByRole("button", { name: /Move .* week/ })).toBeNull();
    // Every answer sits in one list; two of them ask for a reason.
    const user = userEvent.setup();
    await user.click(answerField("Resolve this prior plan"));
    expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual([
      "Done",
      "Continue this week",
      "Move to next week",
      "Paused…",
      "Won’t do…",
    ]);
    await user.click(screen.getByRole("menuitem", { name: "Paused…" }));
    await waitFor(() => {
      expect(
        within(screen.getByRole("dialog", { name: /Resolve this prior plan/ })).getByRole(
          "textbox",
        ),
      ).toHaveFocus();
    });
  });

  it("replans historical work after choosing a parent with one automatically applied stage", async () => {
    const user = userEvent.setup();
    const sourceReportId = "a0000000-0000-4000-8000-000000000020";
    const sourceRecordId = "a0000000-0000-4000-8000-000000000021";
    const stableId = "a0000000-0000-4000-8000-000000000022";
    const openWork: LeadOpenWorkHistoryOccurrence = {
      source: "published",
      reportId: sourceReportId,
      reportSectionId: "a0000000-0000-4000-8000-000000000023",
      periodStart: new Date("2026-07-06T00:00:00.000Z"),
      periodEnd: new Date("2026-07-12T00:00:00.000Z"),
      parent: { kind: "product", id: PROJECT_ID, name: "Payments" },
      item: {
        id: sourceRecordId,
        stableId,
        projectId: PROJECT_ID,
        activityId: null,
        type: "next",
        text: "Deferred provider rollout",
        tag: "delivery",
        workflowStatus: "postponed",
        carriedOver: false,
        pausedReason: null,
        stageNames: ["Testing"],
      },
    };
    // Mock mirrors the real call signature; the unused parameter keeps the rest in position.
    const resolvePlan = vi.fn((_input: unknown, section: ReportSectionReadModel) =>
      Promise.resolve({
        section: {
          ...section,
          version: section.version + 1,
          items: [
            ...section.items,
            {
              ...openWork.item,
              id: "a0000000-0000-4000-8000-000000000024",
              workflowStatus: "planned" as const,
            },
          ],
        },
        stableId,
        replayed: false,
      }),
    );
    render(
      <Wrapper openWork={[openWork]} resolvePlan={resolvePlan}>
        <LeadForm reportId={REPORT_ID} mode="overview" />
      </Wrapper>,
    );

    await user.click(await screen.findByRole("button", { name: /^Last week/ }));
    await user.click(await screen.findByRole("button", { name: /^Replan deferred work: /u }));
    const composer = screen.getByRole("form", { name: "Resolve plan" });
    expect(within(composer).getByRole("button", { name: "Plan next" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await user.click(within(composer).getByText("Parent and stages"));
    await user.selectOptions(
      within(composer).getByLabelText("Report object"),
      `product:${SECOND_PROJECT_ID}`,
    );
    expect(within(composer).getByText("Applied automatically")).toBeVisible();
    await user.click(within(composer).getByRole("button", { name: "Save outcome" }));

    await vi.waitFor(
      () => {
        expect(screen.queryByText("Select at least one stage.")).not.toBeInTheDocument();
        expect(resolvePlan).toHaveBeenCalledTimes(1);
      },
      { timeout: 1000 },
    );
    expect(resolvePlan.mock.calls[0]?.[0]).toMatchObject({
      source: {
        kind: "prior",
        reportId: sourceReportId,
        recordId: sourceRecordId,
      },
      outcome: "plan_next",
      text: "Deferred provider rollout",
      parent: { kind: "product", id: SECOND_PROJECT_ID },
      stageNames: ["Analysis"],
    });
    await pollUntil(() => {
      expect(
        screen.queryByRole("button", {
          name: /^Replan deferred work: /u,
        }),
      ).not.toBeInTheDocument();
    });
  });

  it("asks before discarding edited plan text on Escape and Cancel", async () => {
    const user = userEvent.setup();
    const openWork: LeadOpenWorkHistoryOccurrence = {
      source: "published",
      reportId: "a0000000-0000-4000-8000-000000000020",
      reportSectionId: "a0000000-0000-4000-8000-000000000023",
      periodStart: new Date("2026-07-06T00:00:00.000Z"),
      periodEnd: new Date("2026-07-12T00:00:00.000Z"),
      parent: { kind: "product", id: PROJECT_ID, name: "Payments" },
      item: {
        id: "a0000000-0000-4000-8000-000000000021",
        stableId: "a0000000-0000-4000-8000-000000000022",
        projectId: PROJECT_ID,
        activityId: null,
        type: "next",
        text: "Deferred provider rollout",
        tag: "delivery",
        workflowStatus: "postponed",
        carriedOver: false,
        pausedReason: null,
        stageNames: ["Testing"],
      },
    };
    render(
      <Wrapper openWork={[openWork]}>
        <LeadForm reportId={REPORT_ID} mode="overview" />
      </Wrapper>,
    );

    await user.click(await screen.findByRole("button", { name: /^Last week/ }));
    await user.click(await screen.findByRole("button", { name: /^Replan deferred work: /u }));
    // An untouched composer closes without asking.
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("form", { name: "Resolve plan" })).toBeNull();

    await user.click(await screen.findByRole("button", { name: /^Last week/ }));
    await user.click(await screen.findByRole("button", { name: /^Replan deferred work: /u }));
    const text = screen.getByRole("textbox", {
      name: "Next-period commitment",
    });
    await user.type(text, " edited");
    await user.keyboard("{Escape}");
    expect(await screen.findByRole("heading", { name: "Discard changes?" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Keep editing" }));
    expect(screen.getByRole("form", { name: "Resolve plan" })).toBeVisible();
    expect(screen.getByRole("textbox", { name: "Next-period commitment" })).toHaveValue(
      "Deferred provider rollout edited",
    );

    await user.click(
      within(screen.getByRole("form", { name: "Resolve plan" })).getByRole("button", {
        name: "Cancel",
      }),
    );
    await user.click(await screen.findByRole("button", { name: "Discard" }));
    expect(screen.queryByRole("form", { name: "Resolve plan" })).toBeNull();
  });

  it("marks active work done through the canonical progress editor", async () => {
    const user = userEvent.setup();
    const resolvePlan = vi.fn();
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
      <Wrapper resolvePlan={resolvePlan} saveDraft={saveDraft}>
        <LeadForm reportId={REPORT_ID} mode="overview" />
      </Wrapper>,
    );
    await chooseUpdateProgress(user, "Current work");
    const editor = screen.getByRole("form", {
      name: "This week update for Payments",
    });
    expect(within(editor).getByRole("textbox", { name: /Description/ })).toHaveValue(
      "Current work",
    );
    await user.click(within(editor).getByRole("button", { name: "Done" }));
    await user.click(within(editor).getByRole("button", { name: "Save" }));
    await pollUntil(() => {
      expect(
        screen.queryByRole("form", {
          name: "This week update for Payments",
        }),
      ).not.toBeInTheDocument();
    });
    await pollUntil(() => {
      expect(saveDraft).toHaveBeenCalledOnce();
    });
    expect(resolvePlan).not.toHaveBeenCalled();
    const done = (
      saveDraft.mock.calls[0]?.[0] as {
        readonly items: ReportSectionReadModel["items"];
      }
    ).items.find((item) => item.text === "Current work");
    expect(done).toMatchObject({ type: "current", workflowStatus: "done" });
    expect(
      within(await itemPreview("Current work")).getByRole("button", {
        name: "All statuses: Current work",
      }),
    ).toHaveAccessibleDescription(/^Done/);
  });
});
