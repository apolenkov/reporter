// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SessionContext, type SessionState } from "../../../../../shared/lib/auth/session-provider";
import { buildLeadFormLoadedViewModel } from "../../../../report-sections";
import {
  makeHistoryEntry,
  makeInput,
  makeSection,
} from "../../../../report-sections/model/lead-form/lead-form-loaded-view-model.fixtures";
import type { LeadFormLoadedProps } from "../shell/lead-form-loaded-inputs/lead-form-loaded";
import type { LeadFormLoadedData } from "../shell/lead-form-loaded-inputs/lead-form-loaded-inputs";
import type { CompletionPresentation } from "../shell/presentation/use-completion-presentation";
import { LeadSlidesPageTop } from "./lead-slides-page-top";

// The week header mounts PeriodNavigator, which navigates through the app
// router; stable stubs let the real header mount in jsdom.
const push = vi.hoisted(() => vi.fn());
const query = vi.hoisted(() => ({ value: "" }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/reporter/report",
  useSearchParams: () => new URLSearchParams(query.value),
}));

const AUTOSAVE = {
  state: "saved" as const,
  lastSavedAt: null,
  dirty: false,
  currentPayloadMatchesSavedBaseline: true,
  isInFlight: false,
  forceSave: vi.fn(() => Promise.resolve()),
};

const READINESS = {
  canOpenConfirmation: true,
  submitPending: false,
  blockingIssues: [],
  pendingReviewCount: 0,
  willAutoPromote: [],
  unsetStatuses: [],
  autosaveState: "saved" as const,
};

const DEADLINE = new Date("2030-01-04T18:00:00.000Z");

const SESSION: SessionState = {
  user: null,
  organization: { shortName: "Demo", fullName: "Product Team", timeZone: "UTC" },
  isLoading: false,
  isAuthenticated: true,
};

interface ViewOptions {
  readonly submitted?: boolean;
  readonly readOnly?: boolean;
  readonly foreign?: boolean;
  readonly pendingReopen?: boolean;
  readonly visibility?: "mine" | "everyone";
}

function makeView(options: ViewOptions = {}): LeadFormLoadedProps {
  const { submitted = false, readOnly = false, foreign = false } = options;
  const section = makeSection();
  const history = [
    makeHistoryEntry(section.reportId, "2026-12-21T00:00:00.000Z", {
      periodEnd: new Date("2026-12-27T00:00:00.000Z"),
      deadline: DEADLINE,
      sectionStatus: submitted ? "submitted" : "draft",
    }),
  ];
  const viewModel = {
    ...buildLeadFormLoadedViewModel(
      makeInput({
        history,
        serverReadOnly: readOnly || submitted,
        isSubmitted: submitted,
        canRequestReopen: true,
        hasPendingReopen: options.pendingReopen === true,
        organizationTimeZone: "UTC",
      }),
    ),
    hasArchivedPeriods: true,
  };
  const data = {
    byPeriodData: { section },
    toolbarVisibility: options.visibility ?? "mine",
    onRecordVisibilityChange: vi.fn(),
    isForeignSlidesDeck: foreign,
    targetReportId: section.reportId,
    activeReportId: section.reportId,
  } as unknown as LeadFormLoadedData;
  return {
    data,
    viewModel,
    draftSection: section,
    autosave: AUTOSAVE,
    submitReadiness: READINESS,
    draftActions: {} as never,
    writeActions: {
      fillFromPending: false,
      handleFillFrom: vi.fn(),
      reopenPending: false,
      openReopenDialog: vi.fn(),
      revokePending: false,
      handleRevoke: vi.fn(),
      handleSubmit: vi.fn(),
    } as never,
    isSlidesMode: true,
    isSubmitted: submitted,
    pinnedReportId: section.reportId,
    showArchivePeriods: false,
    onShowArchivePeriodsChange: vi.fn(),
    unsetOwnStageCount: 0,
  };
}

function makeCompletion(): CompletionPresentation {
  return {
    completionActions: {
      autosave: AUTOSAVE,
      onSubmit: vi.fn(),
      submitDisabled: false,
      submitDisabledReason: undefined,
      pendingReviewCount: 0,
      onReviewPending: vi.fn(),
    },
    readiness: READINESS,
    showCompletionSurface: false,
  };
}

function topElement(view: LeadFormLoadedProps, completion = makeCompletion()) {
  return (
    <SessionContext.Provider value={SESSION}>
      <LeadSlidesPageTop view={view} completion={completion} />
    </SessionContext.Provider>
  );
}

function renderTop(view: LeadFormLoadedProps) {
  return render(topElement(view));
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-22T09:00:00.000Z"));
});

afterEach(() => {
  query.value = "";
  push.mockClear();
  vi.useRealTimers();
});

describe("LeadSlidesPageTop", () => {
  it.each([
    ["", "step=preview"],
    ["mode=slides&slide=3&authorId=other", "slide=3&step=preview"],
    ["slide=1&slide=2", "step=preview"],
  ])("opens Review without losing the selected slide for %s", async (search, expected) => {
    query.value = search;
    const completion = makeCompletion();
    const issue = { id: "empty", label: "Missing weekly record" };
    render(
      topElement(makeView({}), {
        ...completion,
        readiness: { ...READINESS, canOpenConfirmation: false, blockingIssues: [issue] },
        completionActions: {
          ...completion.completionActions,
          submitDisabled: true,
          submitDisabledReason: issue.label,
        },
      }),
    );
    expect(screen.queryByText(issue.label)).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Next → Review" }));
    expect(push).toHaveBeenCalledWith(`/reporter/report?${expected}`);
    expect(completion.completionActions.onSubmit).not.toHaveBeenCalled();
  });

  it("shows one view switch in the week header and no second toolbar", () => {
    renderTop(makeView());

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "Week of December 21–\u206027",
    );
    expect(screen.getByRole("button", { name: "Previous period" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next period" })).toBeInTheDocument();
    expect(screen.queryByText("My Report")).not.toBeInTheDocument();
    expect(screen.getByTestId("overview-save-state")).toHaveTextContent("All changes saved");

    const tabs = screen.getByTestId("lead-week-actions");
    expect(screen.queryByTestId("slides-view-tabs")).toBeNull();
    expect(within(tabs).getByRole("link", { name: "Report" })).toHaveAttribute(
      "href",
      `/reporter/report/${makeSection().reportId}`,
    );
    expect(within(tabs).getByRole("link", { name: "Slides" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getAllByRole("link", { name: "Slides" })).toHaveLength(1);
    expect(screen.queryByRole("button", { name: "Show full screen" })).toBeNull();
  });

  it("keeps week picking, archive and the deadline in the more menu without a slides item", async () => {
    const user = userEvent.setup();
    renderTop(makeView());

    const menu = screen.getByTestId("lead-week-more");
    await user.click(within(menu).getByLabelText("More report actions"));
    expect(within(menu).getByRole("combobox")).toBeInTheDocument();
    expect(
      within(menu).getByRole("switch", { name: "Show closed (archived) report periods" }),
    ).toBeInTheDocument();
    expect(within(menu).queryByRole("link", { name: "Slides" })).toBeNull();
    expect(within(menu).getByRole("group", { name: "Record visibility" })).toBeVisible();
    expect(within(menu).getByText(/left$/u)).toBeInTheDocument();
  });

  it.each(["mine", "everyone"] as const)("marks %s in the visibility menu", async (visibility) => {
    renderTop(makeView({ visibility }));

    await userEvent.setup().click(screen.getByLabelText("More report actions"));
    const tabs = screen.getByRole("group", { name: "Record visibility" });
    const mine = within(tabs).getByRole("button", { name: "Mine only" });
    const everyone = within(tabs).getByRole("button", { name: "Everyone" });
    expect(mine).toHaveAttribute("aria-pressed", String(visibility === "mine"));
    expect(everyone).toHaveAttribute("aria-pressed", String(visibility === "everyone"));
  });

  it("disables visibility on a foreign deck and offers no edits", async () => {
    renderTop(makeView({ foreign: true }));

    await userEvent.setup().click(screen.getByLabelText("More report actions"));
    const tabs = screen.getByRole("group", { name: "Record visibility" });
    expect(within(tabs).getByRole("button", { name: "Mine only" })).toBeDisabled();
    expect(within(tabs).getByRole("button", { name: "Everyone" })).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Submit" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Request reopen" })).not.toBeInTheDocument();
  });

  it("offers submission without a correction shortcut on editable slides", () => {
    renderTop(makeView());

    expect(screen.getByRole("button", { name: "Submit" })).toBeEnabled();
    expect(screen.queryByRole("button", { name: "What to fix" })).toBeNull();
  });

  it("offers no edit buttons on a read-only draft", () => {
    renderTop(makeView({ readOnly: true }));

    expect(screen.queryByRole("button", { name: "Submit" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Request reopen" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Save/ })).not.toBeInTheDocument();
  });

  it("shows the submitted state and keeps the reopen request in the primary slot", () => {
    const { rerender } = renderTop(makeView({ submitted: true }));

    expect(screen.getByTestId("lead-report-status-line")).toHaveTextContent("Submitted");
    expect(screen.getByRole("button", { name: "Request reopen" })).toBeInTheDocument();

    rerender(topElement(makeView({ submitted: true, pendingReopen: true })));
    expect(screen.getByTestId("lead-report-status-line")).toHaveTextContent("reopen requested");
    expect(screen.getByRole("status")).toHaveTextContent("Reopen requested");
    expect(screen.queryByRole("button", { name: "Request reopen" })).not.toBeInTheDocument();
  });
});
