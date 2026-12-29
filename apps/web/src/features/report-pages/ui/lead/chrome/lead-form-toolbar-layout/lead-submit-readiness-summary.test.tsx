import { onlineManager } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { I18nProvider } from "../../../../../../i18n/provider";
import {
  type LeadSubmitReadiness,
  StatusOverview,
  type StatusOverviewModel,
} from "../../../../../report-sections";
import { LeadSubmitReadinessSummary } from "./lead-submit-readiness-summary";

const ready: LeadSubmitReadiness = {
  unsetStatuses: [],
  willAutoPromote: [],
  blockingIssues: [],
  pendingReviewCount: 0,
  autosaveState: "saved",
  submitPending: false,
  canOpenConfirmation: true,
};

describe("LeadSubmitReadinessSummary", () => {
  it("visibly describes the disabled summary Submit beside the button", () => {
    render(
      <LeadSubmitReadinessSummary
        readiness={{
          ...ready,
          canOpenConfirmation: false,
          blockingIssues: [
            {
              id: "missing-draft",
              label: "The report draft is not available.",
            },
          ],
        }}
        onSubmit={vi.fn()}
        showSubmitAction
      />,
    );
    const submit = screen.getByRole("button", { name: "Submit report" });
    expect(submit).toHaveAccessibleDescription("The report draft is not available.");
    expect(submit.parentElement).toHaveTextContent("The report draft is not available.");
  });

  it("suppresses redundant save copy when the page owns the save indicator", () => {
    render(
      <LeadSubmitReadinessSummary
        readiness={ready}
        onSubmit={vi.fn()}
        showAutosaveStatus={false}
      />,
    );
    expect(screen.queryByText("Draft is saved.")).toBeNull();
  });
  it("announces ready state without duplicating the global submit action", () => {
    const onSubmit = vi.fn();
    render(<LeadSubmitReadinessSummary readiness={ready} onSubmit={onSubmit} />);

    expect(screen.getByRole("heading", { name: "Before you submit" })).toBeInTheDocument();
    expect(screen.getAllByRole("heading", { name: "Before you submit" })).toHaveLength(1);
    expect(screen.getByRole("status")).toHaveTextContent("This report is ready to submit.");
    expect(screen.queryByRole("button", { name: "Submit report" })).toBeNull();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("keeps one status line until a slow draft save finishes on Review", () => {
    const summary = (readiness: LeadSubmitReadiness) => (
      <LeadSubmitReadinessSummary
        readiness={readiness}
        onSubmit={vi.fn()}
        showAutosaveStatus={false}
      />
    );
    const { rerender } = render(summary(ready));
    const status = screen.getByRole("status");
    expect(status).toHaveTextContent("This report is ready to submit.");
    expect(status.querySelector('[data-reserve-label*="offline"]')).toHaveClass(
      "invisible",
      "col-start-1",
      "row-start-1",
    );
    for (const autosaveState of ["pending", "saving"] as const) {
      rerender(summary({ ...ready, autosaveState, canOpenConfirmation: false }));
      expect(status).toHaveTextContent(/^Saving changes…$/);
      expect(screen.queryByRole("list")).toBeNull();
    }
    rerender(summary(ready));
    expect(status).toHaveTextContent("This report is ready to submit.");
  });

  it("announces each save phase only once inside the form summary", () => {
    const summary = (autosaveState: "pending" | "saving") => (
      <LeadSubmitReadinessSummary readiness={{ ...ready, autosaveState }} onSubmit={vi.fn()} />
    );
    const { rerender } = render(summary("pending"));
    expect(screen.getByRole("status")).toHaveTextContent("Draft changes are waiting to save.");
    expect(screen.queryByText("Saving changes…")).toBeNull();
    rerender(summary("saving"));
    expect(screen.getByRole("status")).toHaveTextContent("Draft changes are saving.");
    expect(screen.queryByText("Saving changes…")).toBeNull();
  });

  it("reserves the full localized offline notice before the connection drops", () => {
    const summary = (
      <I18nProvider initialLocale="ru">
        <LeadSubmitReadinessSummary
          readiness={{ ...ready, autosaveState: "pending" }}
          onSubmit={vi.fn()}
          showAutosaveStatus={false}
        />
      </I18nProvider>
    );
    const { unmount } = render(summary);
    const line = screen.getByRole("status");
    const reserve = line.querySelector<HTMLElement>('[data-reserve-label^="Вы не в сети"]');
    expect(reserve).toHaveAttribute("aria-hidden", "true");
    expect(line).not.toHaveTextContent(/Вы не в сети/u);
    unmount();
    onlineManager.setOnline(false);
    try {
      render(summary);
      expect(screen.getByRole("status").textContent).toBe(reserve?.dataset.reserveLabel);
    } finally {
      onlineManager.setOnline(true);
    }
  });

  it("explains the offline pause instead of claiming a save is in flight", () => {
    const saving: LeadSubmitReadiness = { ...ready, autosaveState: "saving" };
    onlineManager.setOnline(false);
    try {
      const { unmount } = render(
        <LeadSubmitReadinessSummary readiness={saving} onSubmit={vi.fn()} />,
      );
      expect(screen.getByText(/paused while you’re offline/)).toBeInTheDocument();
      expect(screen.queryByText("Draft changes are saving.")).not.toBeInTheDocument();
      unmount();
    } finally {
      onlineManager.setOnline(true);
    }

    render(<LeadSubmitReadinessSummary readiness={saving} onSubmit={vi.fn()} />);
    expect(screen.getByText("Draft changes are saving.")).toBeInTheDocument();
  });

  it("offers Submit when the caller has no sticky completion path", async () => {
    const onSubmit = vi.fn();
    render(<LeadSubmitReadinessSummary readiness={ready} onSubmit={onSubmit} showSubmitAction />);

    await userEvent.click(screen.getByRole("button", { name: "Submit report" }));
    expect(onSubmit).toHaveBeenCalledOnce();
  });

  it("links risk-stage blockers to report details without adding another submit action", async () => {
    render(
      <>
        <div id="report-details" tabIndex={-1} />
        <LeadSubmitReadinessSummary
          readiness={{
            ...ready,
            blockingIssues: [
              {
                id: "risk-stage:p1",
                label: "Portal: specify stages for committed risks.",
                overviewFocus: "report-details",
              },
            ],
            canOpenConfirmation: false,
          }}
          onSubmit={vi.fn()}
        />
      </>,
    );

    expect(screen.getByRole("status")).toHaveTextContent(
      "1 to review. Complete the items below before submitting.",
    );
    expect(screen.getByText("Fix before submitting")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Submit report" })).toBeNull();
    await userEvent.click(
      screen.getByRole("link", {
        name: "Portal: specify stages for committed risks.",
      }),
    );
    expect(document.getElementById("report-details")).toHaveFocus();
  });

  it("announces the review counter while continuations are pending", () => {
    render(
      <LeadSubmitReadinessSummary
        readiness={{
          ...ready,
          pendingReviewCount: 1,
          blockingIssues: [
            {
              id: "submit-validation:UNCONFIRMED_CARRIED_ITEM:a",
              label: 'Review "A".',
            },
            {
              id: "risk-stage:b",
              label: 'Review "B".',
            },
          ],
          canOpenConfirmation: false,
        }}
        onSubmit={vi.fn()}
      />,
    );

    expect(screen.getByRole("status")).toHaveTextContent(
      "2 to review. Complete the items below before submitting.",
    );
  });

  it("links a carried-item blocker to its exact Overview progress control", async () => {
    const overviewFocus = "confirm:current:carried-item";
    render(
      <>
        <button
          id={overviewFocus}
          aria-label="Status of Carried work"
          data-overview-focus={overviewFocus}
        >
          Status
        </button>
        <LeadSubmitReadinessSummary
          readiness={{
            ...ready,
            blockingIssues: [
              {
                id: "submit-validation:UNCONFIRMED_CARRIED_ITEM:carried-item",
                label: 'Review "Carried work".',
                overviewFocus,
              },
            ],
            canOpenConfirmation: false,
          }}
          onSubmit={vi.fn()}
        />
      </>,
    );

    const link = screen.getByRole("link", {
      name: 'Review "Carried work".',
    });
    expect(link).toHaveAttribute("href", `#${overviewFocus}`);
    await userEvent.click(link);
    expect(screen.getByRole("button", { name: "Status of Carried work" })).toHaveFocus();
  });

  it("leaves modified completion-link activation to native navigation", () => {
    const overviewFocus = "confirm:current:carried-item";
    window.history.replaceState(null, "", "/reporter/report/report-1");
    render(
      <>
        <button
          id={overviewFocus}
          aria-label="Status of Carried work"
          data-overview-focus={overviewFocus}
        >
          Status
        </button>
        <LeadSubmitReadinessSummary
          readiness={{
            ...ready,
            blockingIssues: [
              {
                id: "submit-validation:UNCONFIRMED_CARRIED_ITEM:carried-item",
                label: 'Review "Carried work".',
                overviewFocus,
              },
            ],
            canOpenConfirmation: false,
          }}
          onSubmit={vi.fn()}
        />
      </>,
    );

    const target = screen.getByRole("button", {
      name: "Status of Carried work",
    });
    const allowed = fireEvent.click(
      screen.getByRole("link", {
        name: 'Review "Carried work".',
      }),
      { metaKey: true },
    );

    expect(allowed).toBe(true);
    expect(target).not.toHaveFocus();
    expect(window.location.hash).toBe("");
  });

  it("expands a collapsed unit before focusing its exact carried progress control", async () => {
    const overviewFocus = "confirm:current:carried-third";
    window.history.replaceState(null, "", "/reporter/report/report-1");
    const currentItem = (index: number, stableId: string, text: string) => ({
      key: `current:${stableId}`,
      recordId: `record-${String(index)}`,
      source: "current" as const,
      editTarget: {
        recordId: `record-${String(index)}`,
        source: "current" as const,
      },
      stableId,
      text,
      tag: "delivery",
      stageNames: [],
      pausedReason: null,
      resolution: null,
      outcomeHistory: [],
      comments: [],
      canResolve: true,
      canRestore: false,
      workflowStatus: "in_progress" as const,
      needsConfirmation: true,
      continuity: "continued" as const,
    });
    const model: StatusOverviewModel = {
      periods: {
        previouslyPlanned: "24–30 Aug 2026",
        currentWeek: "31 Aug–6 Sep 2026",
        nextWeek: "7–13 Sep 2026",
      },
      previousPlanSource: "published",
      sourceCounts: { previouslyPlanned: 0, currentWeek: 3, nextWeek: 0 },
      units: [
        {
          key: "product:portal",
          id: "portal",
          kind: "product",
          name: "Portal",
          historical: false,
          status: "on-track",
          stages: [],
          linkedProducts: [],
          columns: {
            lastWeek: { availability: "available", items: [] },
            priorCommitments: { availability: "available", items: [] },
            currentWeek: {
              availability: "available",
              items: [
                currentItem(1, "carried-first", "First carried work"),
                currentItem(2, "carried-second", "Second carried work"),
                currentItem(3, "carried-third", "Third carried work"),
              ],
            },
            nextWeek: { availability: "available", items: [] },
          },
        },
      ],
    };
    render(
      <>
        <StatusOverview model={model} onEditItem={vi.fn()} onSetStatus={vi.fn()} />
        <LeadSubmitReadinessSummary
          readiness={{
            ...ready,
            blockingIssues: [
              {
                id: "submit-validation:UNCONFIRMED_CARRIED_ITEM:carried-third",
                label: 'Review "Third carried work".',
                overviewFocus,
              },
            ],
            canOpenConfirmation: false,
          }}
          onSubmit={vi.fn()}
        />
      </>,
    );

    const disclosure = screen.getByRole("button", { name: /^Collapse / });
    await userEvent.click(disclosure);
    const progress = document.getElementById(overviewFocus);
    expect(disclosure).toHaveAttribute("aria-expanded", "false");
    // Hidden on screen by a class, so that paper still prints the collapsed records.
    expect(progress?.closest("[inert]")).toHaveClass("hidden");

    await userEvent.click(
      screen.getByRole("link", {
        name: 'Review "Third carried work".',
      }),
    );

    expect(disclosure).toHaveAttribute("aria-expanded", "true");
    expect(progress).toBeVisible();
    expect(progress).toHaveFocus();
    expect(window.location.hash).toBe(`#${overviewFocus}`);
  });

  it("explains when the current draft payload is unavailable", () => {
    render(
      <LeadSubmitReadinessSummary
        readiness={{
          ...ready,
          blockingIssues: [
            {
              id: "missing-draft",
              label: "The report draft is not available.",
            },
          ],
          canOpenConfirmation: false,
        }}
        onSubmit={vi.fn()}
      />,
    );

    expect(screen.getByText("The report draft is not available.")).toBeInTheDocument();
  });

  it("announces an in-progress submission instead of claiming readiness", () => {
    render(
      <LeadSubmitReadinessSummary
        readiness={{
          ...ready,
          submitPending: true,
          canOpenConfirmation: false,
        }}
        onSubmit={vi.fn()}
      />,
    );

    expect(screen.getByRole("status")).toHaveTextContent("Submitting report…");
    expect(screen.queryByRole("button", { name: "Submit report" })).toBeNull();
  });

  it("keeps the open-edit warning when the open card already corrects every row", () => {
    const blocked: LeadSubmitReadiness = {
      ...ready,
      canOpenConfirmation: false,
      blockingIssues: [
        {
          id: "submit-validation:UNCONFIRMED_CARRIED_ITEM:carried-item",
          label: 'Review "Carried work".',
          overviewFocus: "confirm:current:carried-item",
        },
      ],
    };
    const summary = (pendingInput: boolean) => (
      <LeadSubmitReadinessSummary
        previewIssues={[]}
        pendingInput={pendingInput}
        readiness={blocked}
        onSubmit={vi.fn()}
      />
    );
    const { rerender } = render(summary(true));
    expect(
      screen.getByText("Save or discard the open changes to edit another item."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("list")).toBeNull();
    expect(screen.queryByText("Fix before submitting")).toBeNull();
    expect(screen.getByRole("region", { name: "Fix before submitting" })).toBeInTheDocument();
    rerender(summary(false));
    expect(screen.queryByText("Save or discard the open changes to edit another item.")).toBeNull();
    // Nothing is left to show, so the empty:hidden panel hides itself again.
    expect(screen.getByTestId("lead-submit-readiness")).toBeEmptyDOMElement();
  });

  it("keeps a pending-validation blocker readable but unlinked until the input closes", () => {
    const issue = {
      id: "submit-validation:UNCONFIRMED_CARRIED_ITEM:a",
      label: 'Review "A".',
      overviewFocus: "confirm:current:a",
    };
    const summary = (pendingInput: boolean) => (
      <LeadSubmitReadinessSummary
        previewIssues={[issue]}
        pendingInput={pendingInput}
        readiness={{ ...ready, blockingIssues: [issue], canOpenConfirmation: false }}
        onSubmit={vi.fn()}
      />
    );
    const { rerender } = render(summary(true));
    // The blocker stays readable, but no link leads focus out of the open input.
    expect(screen.getByRole("listitem")).toHaveTextContent('Review "A".');
    expect(screen.queryByRole("link", { name: 'Review "A".' })).toBeNull();
    expect(
      screen.getByText("Save or discard the open changes to edit another item."),
    ).toBeInTheDocument();
    // The link is suppressed only while the input is open, not dropped for good.
    rerender(summary(false));
    expect(screen.getByRole("link", { name: 'Review "A".' })).toHaveAttribute(
      "href",
      "#confirm:current:a",
    );
  });
});
