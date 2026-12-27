import { useQuery } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReportSectionReadModel } from "@weeklyreport/shared";
import { useState } from "react";
import { afterEach, expect, it, vi } from "vitest";

import { useTRPC } from "../../../../../../../shared/lib/trpc/trpc-context";
import { LeadStatusOverviewContent } from "../../lead-section-preview-auth/lead-status-overview-content/lead-status-overview-content";
import { PROJECT_ID, REPORT_ID, Wrapper } from "../../tests/lead-status-overview.fixtures";
import { useLeadFormEditor } from "../../use-lead-form-data/use-lead-form-editor";

vi.mock("next/navigation", () => ({
  usePathname: () => `/reporter/report/${REPORT_ID}`,
  useRouter: () => ({ replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

afterEach(() => vi.unstubAllGlobals());

function carryRow(carryStep: HTMLElement, text: string): HTMLElement {
  const row = within(carryStep).getByText(text).closest<HTMLElement>("li");
  if (!row) throw new Error(`Expected carry row for ${text}`);
  return row;
}

function ReportSwitchHarness({ secondReportId }: { readonly secondReportId: string }) {
  const [reportId, setReportId] = useState(REPORT_ID);
  const trpc = useTRPC();
  const editor = useLeadFormEditor({ reportId, mode: "overview" });
  const overviewQ = useQuery({
    ...trpc.leadForm.statusOverview.queryOptions({ reportId }),
    placeholderData: (previous) => previous,
  });
  if (!overviewQ.data) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setReportId(secondReportId);
        }}
      >
        Switch report
      </button>
      <LeadStatusOverviewContent
        targetReportId={reportId}
        output={overviewQ.data}
        editor={editor}
        refreshError={false}
        onRefresh={() => undefined}
      />
    </>
  );
}

it("resets keptNextIds when switching reports without unmounting the overview controller", async () => {
  const user = userEvent.setup();
  const secondReportId = "a0000000-0000-4000-8000-000000000401";
  const sharedPriorPlan: ReportSectionReadModel["items"][number] = {
    id: "a0000000-0000-4000-8000-000000000471",
    stableId: "a0000000-0000-4000-8000-000000000013",
    projectId: PROJECT_ID,
    activityId: null,
    type: "next",
    text: "Next work",
    tag: "delivery",
    workflowStatus: "planned",
    carriedOver: false,
    stageNames: ["Development"],
  };

  render(
    <Wrapper predecessorItem={sharedPriorPlan}>
      <ReportSwitchHarness secondReportId={secondReportId} />
    </Wrapper>,
  );

  const carryStep = await screen.findByTestId("guided-carry-step");
  const candidateList = within(carryStep).getByRole("list", {
    name: "Prior plans awaiting an outcome",
  });
  expect(within(candidateList).getByText("Next work")).toBeVisible();

  await user.click(within(candidateList).getByRole("button", { name: "Next week" }));
  await waitFor(() => {
    expect(within(carryStep).getByText(/No unfinished items remain from last week/)).toBeVisible();
  });

  await user.click(screen.getByRole("button", { name: "Switch report" }));

  const reloadedList = await waitFor(async () => {
    const step = await screen.findByTestId("guided-carry-step");
    return within(step).getByRole("list", { name: "Prior plans awaiting an outcome" });
  });
  expect(within(reloadedList).getByText("Next work")).toBeVisible();
  expect(within(reloadedList).getByRole("button", { name: "Next week" })).toBeVisible();
});

function CarrySwitchHarness({ secondReportId }: { readonly secondReportId: string }) {
  const [reportId, setReportId] = useState(REPORT_ID);
  const trpc = useTRPC();
  const editor = useLeadFormEditor({ reportId: REPORT_ID, mode: "overview" });
  const overviewQ = useQuery({
    ...trpc.leadForm.statusOverview.queryOptions({ reportId }),
    placeholderData: (previous) => previous,
  });
  if (!overviewQ.data) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setReportId(secondReportId);
        }}
      >
        Switch report
      </button>
      <LeadStatusOverviewContent
        targetReportId={reportId}
        output={{ ...overviewQ.data, current: { ...overviewQ.data.current, reportId } }}
        editor={editor}
        refreshError={false}
        onRefresh={() => undefined}
      />
    </>
  );
}

it("resets pending carry choices when switching reports on the same mounted shell", async () => {
  const user = userEvent.setup();
  const secondReportId = "a0000000-0000-4000-8000-000000000501";
  const sharedPriorItem: ReportSectionReadModel["items"][number] = {
    id: "a0000000-0000-4000-8000-000000000571",
    stableId: "a0000000-0000-4000-8000-000000000572",
    projectId: PROJECT_ID,
    activityId: null,
    type: "current",
    text: "Finish gateway migration",
    tag: "delivery",
    workflowStatus: "in_progress",
    carriedOver: false,
    stageNames: ["Development"],
  };

  render(
    <Wrapper predecessorItem={sharedPriorItem}>
      <CarrySwitchHarness secondReportId={secondReportId} />
    </Wrapper>,
  );

  const carryStep = await screen.findByTestId("guided-carry-step");
  const row = carryRow(carryStep, "Finish gateway migration");
  const group = within(row).getByRole("group", {
    name: "Destination: Finish gateway migration",
  });
  await user.click(within(group).getByRole("button", { name: "Next week" }));
  expect(within(group).getByRole("button", { name: "Next week" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  await user.click(screen.getByRole("button", { name: "Switch report" }));

  const nextCarryStep = await screen.findByTestId("guided-carry-step");
  const nextRow = carryRow(nextCarryStep, "Finish gateway migration");
  const nextGroup = within(nextRow).getByRole("group", {
    name: "Destination: Finish gateway migration",
  });
  expect(within(nextGroup).getByRole("button", { name: "Next week" })).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  expect(within(nextCarryStep).getByTestId("guided-carry-tally")).toHaveTextContent(
    "This week 0 · Next 0 · Pause 0",
  );
});
