import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReportSectionReadModel } from "@weeklyreport/shared";
import { describe, expect, it, vi } from "vitest";

import { OverviewRecordContext, StatusOverview } from "../../../../../report-sections";
import { makeDraftMergeSection } from "../../../../../report-sections/model/lead-form/draft/lead-form-draft-merge-test-fixtures";
import { model } from "../../../../../report-sections/ui/status-overview-status-input/status-overview.fixtures";
import { focusCompletionIssue } from "../overview-completion-focus/overview-completion-focus";
import { LeadOverviewReviewFeedback } from "./lead-overview-review-feedback";
function withReviewerFeedback(section: ReportSectionReadModel): ReportSectionReadModel {
  const firstItem = section.items[0];
  if (!firstItem) throw new Error("Expected the fixture to contain an item");
  return {
    ...section,
    items: [
      {
        ...firstItem,
        comments: [
          {
            id: "10101010-1010-4010-8010-101010101010",
            reviewerId: "20202020-2020-4020-8020-202020202020",
            reviewerName: "Department Head",
            text: "Clarify the delivery outcome.",
            createdAt: new Date("2026-09-05T08:00:00Z"),
          },
        ],
      },
      ...section.items.slice(1),
    ],
  };
}

function Harness({
  initialSection = withReviewerFeedback(makeDraftMergeSection()),
}: {
  readonly initialSection?: ReportSectionReadModel;
}) {
  return <LeadOverviewReviewFeedback section={initialSection} placement="support" />;
}
describe("LeadOverviewReviewFeedback", () => {
  it("keeps reviewer comments above the cards", () => {
    render(<Harness />);

    expect(screen.getByTestId("lead-review-feedback")).toHaveTextContent(
      "Clarify the delivery outcome.",
    );
  });

  it("does not duplicate priority changes-requested feedback in the lower support block", () => {
    const section: ReportSectionReadModel = {
      ...makeDraftMergeSection(),
      reviews: [
        {
          reviewerId: "20202020-2020-4020-8020-202020202020",
          reviewerName: "Department Head",
          verdict: "changes_requested",
          judgedVersion: 1,
          isCurrent: true,
          comment: "Add the missing outcome details.",
          createdAt: new Date("2026-09-05T08:00:00Z"),
        },
      ],
    };
    render(<Harness initialSection={section} />);

    expect(screen.queryByTestId("lead-review-feedback")).not.toBeInTheDocument();
  });

  it.each(["risk", "decision"] as const)(
    "focuses the %s card from feedback and opens its collapsed unit",
    async (kind) => {
      const user = userEvent.setup();
      const base = makeDraftMergeSection();
      const comments = [
        {
          id: "note-1",
          reviewerId: "head-1",
          reviewerName: "Head",
          text: "Clarify this record.",
          createdAt: new Date("2026-09-05T08:00:00Z"),
        },
      ];
      const section = {
        ...base,
        risks: base.risks.map((risk) => ({
          ...risk,
          comments: kind === "risk" ? comments : [],
        })),
        decisions: base.decisions.map((decision) => ({
          ...decision,
          comments: kind === "decision" ? comments : [],
        })),
      };
      const recordId = kind === "risk" ? section.risks[0]?.id : section.decisions[0]?.id;
      const baseUnit = model.units[0];
      if (!baseUnit) throw new Error("Missing test unit");
      const unit = {
        ...baseUnit,
        records: [{ key: kind, recordId, kind, text: "Saved", details: [] }],
      };
      render(
        <>
          <Harness initialSection={section} />
          <StatusOverview variant="week-page" editable model={{ ...model, units: [unit] }} />
        </>,
      );
      await user.click(screen.getByRole("button", { name: `Collapse ${unit.name}` }));
      const text = kind === "risk" ? "Existing risk" : "Existing decision";
      const link = screen.getByRole("link", { name: text });
      const id = kind === "risk" ? section.risks[0]?.id : section.decisions[0]?.id;
      const target = document.getElementById(`review-record:${kind}:${id ?? ""}`);
      expect(target).not.toBeNull();
      await user.click(link);
      await waitFor(() => {
        expect(target).toHaveFocus();
      });
      expect(target?.closest("[inert]")).toBeNull();
    },
  );
});
it("keeps the last return above the first field through draft saves until resubmission", () => {
  const review = {
    reviewerId: "head",
    verdict: "changes_requested",
    judgedVersion: 3,
    isCurrent: true,
    comment: "Include the next step.",
    createdAt: new Date(),
  } as const;
  const section = { ...makeDraftMergeSection(), version: 3, reviews: [review] };
  const priority = (value: ReportSectionReadModel) => (
    <LeadOverviewReviewFeedback section={value} placement="priority" />
  );
  const { rerender } = render(priority(section));
  const reason = screen.getByTestId("section-review-reason");
  const edited = {
    ...section,
    version: 5,
    reviews: [
      { ...review, isCurrent: false, isReturnPending: true },
      { ...review, reviewerId: "older", judgedVersion: 1, isCurrent: false, comment: "Old note" },
    ],
  };
  rerender(priority(edited));
  expect(screen.getByTestId("section-review-reason")).toBe(reason);
  expect(reason).toHaveTextContent(review.comment);
  expect(screen.queryByText("Old note")).toBeNull();
  rerender(priority({ ...edited, status: "submitted", submittedAt: new Date() }));
  expect(screen.queryByTestId("section-review-reason")).toBeNull();
  rerender(priority({ ...edited, reviews: [] }));
  expect(screen.queryByTestId("section-review-reason")).toBeNull();
  rerender(
    priority({ ...edited, reviews: [{ ...review, verdict: "approved", comment: undefined }] }),
  );
  expect(screen.queryByTestId("section-review-reason")).toBeNull();
});

it.each(["risk", "decision"] as const)(
  "reveals a folded %s from What to fix before editing",
  async (kind) => {
    const base = model.units[0];
    if (!base) throw new Error("Missing test unit");
    const record = {
      kind,
      key: `${kind}:one`,
      stableId: "one",
      text: "Explain delay",
      details: [],
    };
    const unit = { ...base, records: [record] };
    const editRecord = vi.fn();
    render(
      <OverviewRecordContext.Provider value={{ active: null, submitted: false, editRecord }}>
        <StatusOverview variant="week-page" editable model={{ ...model, units: [unit] }} />
      </OverviewRecordContext.Provider>,
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: `Collapse ${unit.name}` }));
    act(() => {
      focusCompletionIssue(`finish-${record.key}`);
    });
    expect(screen.getByText(record.text).closest("[inert]")).toBeNull();
    expect(editRecord).toHaveBeenCalledExactlyOnceWith(kind, "one");
  },
);
