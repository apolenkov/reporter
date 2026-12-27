// @vitest-environment jsdom
import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { requestJumpTarget } from "../../../../../shared/lib/keyboard/keyboard-events";
import { useReportJump } from "./use-report-jump";

const page = {
  portfolio: [
    { id: "shown", hasContent: true },
    { id: "draft", hasContent: true },
    { id: "quiet", hasContent: false },
  ],
  accordion: { products: [{ id: "shown" }] },
  activitySections: [
    { authorId: "ann", status: "draft" },
    { authorId: "bob", status: "submitted" },
  ],
} as unknown as Parameters<typeof useReportJump>[0];

describe("useReportJump", () => {
  it("navigates only to what the submitted-only view keeps off the page", () => {
    const navigate = vi.fn();
    renderHook(() => {
      useReportJump(page, navigate);
    });

    for (const anchor of ["product-shown", "product-quiet", "product-draft"]) {
      act(() => {
        requestJumpTarget(`report-${anchor}`);
      });
    }
    act(() => {
      requestJumpTarget("report-lead-bob");
    });
    act(() => {
      requestJumpTarget("report-lead-ann");
    });

    expect(navigate.mock.calls).toEqual([["draft"], ["ann"]]);
  });
});

it("reveals a filtered draft and focuses its exact risk after the report loads", async () => {
  const setSubmissionFilter = vi.fn();
  const draft = {
    ...page,
    submittedOnly: true,
    handlers: { setSubmissionFilter },
    activitySections: [{ authorId: "ann", status: "draft", risks: [{ id: "second" }] }],
  } as unknown as typeof page;
  window.history.replaceState(null, "", "#report-risk-second");
  const target = document.createElement("div");
  target.id = "report-risk-second";
  target.tabIndex = -1;
  target.scrollIntoView = vi.fn();
  try {
    const { rerender } = renderHook(
      (model) => {
        useReportJump(model, vi.fn());
      },
      {
        initialProps: draft,
      },
    );
    expect(setSubmissionFilter).toHaveBeenCalledWith("all");
    document.body.append(target);
    rerender({ ...draft, submittedOnly: false });
    await waitFor(() => {
      expect(document.activeElement).toBe(target);
    });
  } finally {
    target.remove();
    window.history.replaceState(null, "", window.location.pathname);
  }
});
