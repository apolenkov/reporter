import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TRPCClientError } from "@trpc/client";
import type { DraftSavePayload } from "@weeklyreport/shared";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";

import { expectDefined } from "../../../../../../test-utils/expect-defined.js";
import { LeadForm } from "../../shell/lead-form-unfinished-save/lead-form";
import {
  buildHarness,
  makeSection,
  REPORT_ID,
  SECTION_ID,
  submittedHistory,
} from "./lead-form.fill-from-toolbar.fixtures.js";

vi.mock("sonner", () => ({
  toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() },
}));

// Mutable so a test can drive the addressed-route path (`/reporter/report/<id>`),
// which makes LeadSlidesClient resolve inReportMode=true. Vitest allows
// `mock`-prefixed outer vars inside a hoisted vi.mock factory.
const mockRoute = { pathname: "/reporter/report" };

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => mockRoute.pathname,
}));

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  mockRoute.pathname = "/reporter/report";
});

describe("LeadForm mutation wiring — fill-from, toolbar & reopen", () => {
  it("fillFrom success: invalidates leadForm, fires toast.success", async () => {
    const sourceSectionId = "99999999-9999-4999-8999-999999999999";
    const { Wrapper, captured, queryClient } = buildHarness({
      myHistory: submittedHistory(sourceSectionId),
    });
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
    const fillFromEntry = expectDefined(captured["leadForm.fillFrom"]);
    fillFromEntry.mutationFn.mockResolvedValue({
      success: true,
      copiedItems: 1,
    });
    render(
      <Wrapper>
        <LeadForm />
      </Wrapper>,
    );
    await screen.findByText("Autosaved");
    act(() => {
      screen
        .getByRole("button", {
          name: "Fill from most recent submitted period",
        })
        .click();
    });
    const dialog = await screen.findByRole("alertdialog", {
      name: /^Fill from Week \d+\?$/,
    });
    act(() => {
      within(dialog).getByRole("button", { name: "Replace & fill" }).click();
    });
    await waitFor(() => {
      expect(toast.success).toHaveBeenCalledWith("Section filled from the selected period");
    });
    // invalidateLeadForm covers reports.getActive + leadForm.byPeriod.
    expect(invalidateSpy.mock.calls.length).toBeGreaterThanOrEqual(2);
  });

  it("fillFrom CONFLICT (stale target version): surfaces the reload prompt", async () => {
    const sourceSectionId = "99999999-9999-4999-8999-999999999999";
    const { Wrapper, captured } = buildHarness({
      myHistory: submittedHistory(sourceSectionId),
    });
    const conflict = new TRPCClientError("stale");
    Object.defineProperty(conflict, "data", {
      value: { httpStatus: 409, code: "CONFLICT" },
      configurable: true,
    });

    expectDefined(captured["leadForm.fillFrom"]).mutationFn.mockRejectedValue(conflict);
    render(
      <Wrapper>
        <LeadForm />
      </Wrapper>,
    );
    await screen.findByText("Autosaved");
    act(() => {
      screen
        .getByRole("button", {
          name: "Fill from most recent submitted period",
        })
        .click();
    });
    const dialog = await screen.findByRole("alertdialog", {
      name: /^Fill from Week \d+\?$/,
    });
    act(() => {
      within(dialog).getByRole("button", { name: "Replace & fill" }).click();
    });

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith(expect.stringContaining("changed elsewhere"));
    });
  });

  it("fillFrom sends the current target version after an autosave bump", async () => {
    const sourceSectionId = "99999999-9999-4999-8999-999999999999";
    let serverVersion = 1;
    let stageStatus: "green" | "yellow" | "red" | null = null;
    const currentServerSection = () => ({
      ...makeSection(),
      version: serverVersion,
      projects: makeSection().projects.map((project) => ({
        ...project,
        ownedStages: project.ownedStages.map((stage) => ({
          ...stage,
          status: stageStatus,
        })),
      })),
    });
    const { Wrapper, captured } = buildHarness({
      byPeriodQueryFn: () =>
        Promise.resolve({
          section: currentServerSection(),
          readOnly: false,
          canRequestReopen: false,
          publishedLineage: { itemStableIds: [], decisionStableIds: [] },
        }),
      myHistory: [
        {
          sectionId: SECTION_ID,
          reportId: REPORT_ID,
          periodStart: new Date("2026-06-15T00:00:00Z"),
          periodEnd: new Date("2026-06-21T00:00:00Z"),
          reportStatus: "open",
          sectionStatus: "draft",
          submittedAt: null,
          publishedAt: null,
        },
        ...submittedHistory(sourceSectionId),
      ],
    });
    const fillFromEntry = expectDefined(captured["leadForm.fillFrom"]);
    fillFromEntry.mutationFn.mockResolvedValue({
      success: true,
      copiedItems: 1,
    });
    render(
      <Wrapper>
        <LeadForm />
      </Wrapper>,
    );
    expect(await screen.findByText("Autosaved")).toBeInTheDocument();

    const saveDraftEntry = expectDefined(captured["reports.saveDraft"]);
    saveDraftEntry.mutationFn.mockImplementation((input) => {
      serverVersion = 5;
      stageStatus = (input as DraftSavePayload).stageStatuses?.[0]?.status ?? null;
      return Promise.resolve(currentServerSection());
    });
    const editableChip = screen
      .getAllByRole("button")
      .find((button) =>
        /^(Planning|Analysis|Design|Development|Testing|DevOps|Support): (On track|No status)/.test(
          button.getAttribute("aria-label") ?? "",
        ),
      );
    // Load on the real clock; virtualize only the autosave debounce so RTL's
    // subsequent dialog waits do not share the fake-timer lifecycle.
    vi.useFakeTimers();
    act(() => {
      expectDefined(editableChip).click();
    });
    expect(screen.getByText(/Pending|Saving/i)).toBeInTheDocument();
    await act(() => vi.advanceTimersByTimeAsync(5000));
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(saveDraftEntry.mutationFn).toHaveBeenCalledTimes(1);
    vi.useRealTimers();

    const documentActions = screen.getByRole("group", {
      name: "Document actions",
    });
    act(() => {
      within(documentActions)
        .getByRole("button", {
          name: "Fill from most recent submitted period",
        })
        .click();
    });
    const dialog = await screen.findByRole("alertdialog", {
      name: /^Fill from Week \d+\?$/,
    });
    act(() => {
      within(dialog).getByRole("button", { name: "Replace & fill" }).click();
    });

    await waitFor(() => {
      expect(fillFromEntry.mutationFn).toHaveBeenCalled();
    });
    expect(fillFromEntry.mutationFn.mock.calls.at(0)?.[0]).toEqual({
      targetSectionId: SECTION_ID,
      sourceSectionId,
      version: 5,
    });
  });

  it("renders exactly one shared ReportToolbar container (head-toolbar-parity pin)", async () => {
    // Parity pin: lead form and head shell both render the shared
    // ReportToolbar — the head-side pin lives in head-report-shell.test.tsx.
    const { Wrapper } = buildHarness();
    render(
      <Wrapper>
        <LeadForm />
      </Wrapper>,
    );

    await screen.findByText("Autosaved");

    const toolbar = screen.getByTestId("report-toolbar");
    expect(screen.getAllByTestId("report-toolbar")).toHaveLength(1);
    // One wrapping row keeps both clusters inside the card from 640 to 1023px;
    // the shared toolbar row stops wrapping at md, too early for Slides.
    const [clusterRow, ...otherRows] = Array.from(toolbar.children);
    expect(otherRows).toHaveLength(0);
    expect(clusterRow).toHaveClass("min-w-0", "basis-full", "flex-wrap", "lg:flex-nowrap");
    const mobileRows = Array.from(clusterRow?.children ?? []).filter((child) =>
      child.className.includes("basis-full"),
    );
    expect(mobileRows).toHaveLength(2);
    expect(mobileRows.every((row) => row.className.includes("min-w-0"))).toBe(true);
    expect(mobileRows.every((row) => row.className.includes("md:"))).toBe(false);
  });

  it("keeps every Lead Slides toolbar target in reading order as clusters reflow", async () => {
    const user = userEvent.setup();
    mockRoute.pathname = `/reporter/report/${REPORT_ID}`;
    const historyEntry = ({
      reportId,
      sectionId,
      periodStart,
      archived = false,
    }: {
      readonly reportId: string;
      readonly sectionId: string;
      readonly periodStart: string;
      readonly archived?: boolean;
    }) => ({
      sectionId,
      reportId,
      periodStart: new Date(periodStart),
      periodEnd: new Date(new Date(periodStart).getTime() + 6 * 24 * 60 * 60 * 1000),
      reportStatus: "open" as const,
      sectionStatus: "draft" as const,
      submittedAt: null,
      publishedAt: null,
      archived,
    });
    const { Wrapper } = buildHarness({
      myHistory: [
        historyEntry({
          reportId: "99999999-9999-4999-8999-999999999991",
          sectionId: "99999999-9999-4999-8999-999999999981",
          periodStart: "2026-06-22T00:00:00Z",
        }),
        historyEntry({
          reportId: REPORT_ID,
          sectionId: SECTION_ID,
          periodStart: "2026-06-15T00:00:00Z",
        }),
        historyEntry({
          reportId: "99999999-9999-4999-8999-999999999990",
          sectionId: "99999999-9999-4999-8999-999999999980",
          periodStart: "2026-06-08T00:00:00Z",
          archived: true,
        }),
      ],
    });
    render(
      <Wrapper>
        <LeadForm reportId={REPORT_ID} mode="slides" />
      </Wrapper>,
    );

    const toolbar = await screen.findByRole("group", {
      name: "Context controls",
    });
    const orderedTargets = [
      within(toolbar).getByRole("combobox", {
        name: /select reporting period/i,
      }),
      within(toolbar).getByRole("button", { name: "Next period" }),
      within(toolbar).getByRole("switch", {
        name: "Show closed (archived) report periods",
      }),
      within(toolbar).getByRole("button", { name: "Mine only" }),
      within(toolbar).getByRole("button", { name: "Everyone" }),
      within(toolbar).getByRole("link", { name: "Report" }),
      within(toolbar).getByRole("link", { name: "Slides" }),
      within(toolbar).getByRole("button", { name: "Document" }),
      within(toolbar).getByRole("button", { name: "Presentation" }),
      within(toolbar).getByRole("button", { name: "Show full screen" }),
    ];
    expect(orderedTargets[1]).toBeEnabled();

    const firstTarget = expectDefined(orderedTargets[0]);
    const lastTarget = expectDefined(orderedTargets.at(-1));
    firstTarget.focus();
    const tabOrder: Element[] = [firstTarget];
    for (let step = 0; step < 20; step += 1) {
      if (document.activeElement === lastTarget) break;
      await user.tab();
      if (document.activeElement !== null) tabOrder.push(document.activeElement);
    }

    const targetPositions = orderedTargets.map((target) => tabOrder.indexOf(target));
    expect(targetPositions.every((position) => position >= 0)).toBe(true);
    expect(targetPositions).toEqual([...targetPositions].toSorted((a, b) => a - b));
  });

  it("explains the unavailable next period in Slides mode", async () => {
    const user = userEvent.setup();
    mockRoute.pathname = `/reporter/report/${REPORT_ID}`;
    const { Wrapper } = buildHarness({
      myHistory: [
        {
          sectionId: SECTION_ID,
          reportId: REPORT_ID,
          periodStart: new Date("2026-07-06T00:00:00Z"),
          periodEnd: new Date("2026-07-12T00:00:00Z"),
          reportStatus: "draft" as const,
          sectionStatus: "draft" as const,
          submittedAt: null,
          publishedAt: null,
        },
      ],
    });
    render(
      <Wrapper>
        <LeadForm reportId={REPORT_ID} mode="slides" />
      </Wrapper>,
    );

    const next = await screen.findByRole("button", { name: "Next period" });
    expect(next).toHaveAttribute("aria-disabled", "true");
    await user.click(next);
    expect(toast.info).toHaveBeenCalledWith(
      "This is the latest week. The next report opens on Jul 13, 2026",
    );
  });

  it("submitted-section action: Lead sees Request reopen, not Revoke", async () => {
    // Harness role is hard-coded 'Dev Lead', so only the Lead-visible path
    // (Request reopen) renders; Revoke is Head/Admin.
    const { Wrapper } = buildHarness({ sectionStatus: "submitted" });
    render(
      <Wrapper>
        <LeadForm />
      </Wrapper>,
    );

    expect(await screen.findByRole("button", { name: /Request reopen/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Revoke$/i })).toBeNull();
  });

  it("Request reopen is hidden when canRequestReopen is false", async () => {
    // A submitted section on a closed (published/archived) period, or with a
    // request already pending, comes back with canRequestReopen=false. The
    // control must not render — the client never reconstructs the policy.
    const { Wrapper } = buildHarness({
      sectionStatus: "submitted",
      canRequestReopen: false,
    });
    render(
      <Wrapper>
        <LeadForm />
      </Wrapper>,
    );

    // The toolbar settles, but the Request reopen control stays hidden.
    expect(await screen.findByTestId("report-toolbar")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Request reopen/i })).toBeNull();
  });

  it("reopen request preserves payload, inline error, success reset, and invalidation", async () => {
    document.cookie = "NEXT_LOCALE=en";
    onTestFinished(() => {
      document.cookie = "NEXT_LOCALE=; max-age=0";
    });
    const { Wrapper, captured, queryClient } = buildHarness({
      sectionStatus: "submitted",
    });
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
    const requestReopenEntry = expectDefined(captured["leadForm.requestReopen"]);
    const refusal = "A reopen request for this section is already pending.";
    requestReopenEntry.mutationFn.mockRejectedValueOnce(new Error(refusal));
    render(
      <Wrapper>
        <LeadForm />
      </Wrapper>,
    );

    const requestReopenButton = await screen.findByRole("button", {
      name: /Request reopen/i,
    });
    act(() => {
      requestReopenButton.click();
    });
    const dialog = await screen.findByRole("dialog", {
      name: "Request reopen",
    });
    fireEvent.change(within(dialog).getByLabelText(/Reason/i), {
      target: { value: "  Need to add a carry-over  " },
    });
    act(() => {
      within(dialog).getByRole("button", { name: "Send request" }).click();
    });

    await waitFor(() => {
      expect(requestReopenEntry.mutationFn).toHaveBeenCalled();
    });
    expect(requestReopenEntry.mutationFn.mock.calls.at(0)?.[0]).toEqual({
      reportSectionId: SECTION_ID,
      reason: "Need to add a carry-over",
    });

    expect(await screen.findByText(refusal)).toBeInTheDocument();

    requestReopenEntry.mutationFn.mockResolvedValueOnce({ success: true });
    act(() => {
      within(dialog).getByRole("button", { name: "Send request" }).click();
    });
    await waitFor(() => {
      expect(toast.success).toHaveBeenCalledWith("Reopen request sent to Head");
    });
    expect(invalidateSpy.mock.calls.length).toBeGreaterThanOrEqual(2);
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "Request reopen" })).toBeNull();
    });
    expect(screen.queryByText(refusal)).toBeNull();
  });

  it("draft: Submit is a document action and view mode is a context control", async () => {
    // report-toolbar-layout: the forward commit sits in the Document action
    // row; the framing control (view mode) sits in the Context control row.
    // The commit copy is "Submit" (on the lead page a lead sees
    // only their own section, so "Section" added no information).
    const { Wrapper } = buildHarness();
    render(
      <Wrapper>
        <LeadForm />
      </Wrapper>,
    );
    await screen.findByText("Autosaved");

    const documentActions = screen.getByRole("group", {
      name: "Document actions",
    });
    const contextControls = screen.getByRole("group", {
      name: "Context controls",
    });
    expect(within(documentActions).getByRole("button", { name: "Submit" })).toBeInTheDocument();
    expect(
      within(documentActions).queryByRole("button", {
        name: /submit section|submit report/i,
      }),
    ).toBeNull();
    expect(within(contextControls).getByRole("link", { name: /slides/i })).toBeInTheDocument();
  });

  it("report-toolbar-layout: keeps creation local to sections", async () => {
    const { Wrapper } = buildHarness();
    render(
      <Wrapper>
        <LeadForm />
      </Wrapper>,
    );
    await screen.findByText("Autosaved");

    const documentActions = screen.getByRole("group", {
      name: "Document actions",
    });
    const fillFromButton = within(documentActions).getByRole("button", {
      name: "Fill from most recent submitted period",
    });
    expect(within(documentActions).queryByRole("button", { name: "Save draft now" })).toBeNull();
    const submitButton = within(documentActions).getByRole("button", {
      name: "Submit",
    });

    const orderedButtons = within(documentActions).getAllByRole("button");
    const indexOf = (button: HTMLElement) => orderedButtons.indexOf(button);

    expect(indexOf(fillFromButton)).toBeLessThan(indexOf(submitButton));
    expect(within(documentActions).queryByRole("button", { name: "+ Add" })).toBeNull();
  });
});
