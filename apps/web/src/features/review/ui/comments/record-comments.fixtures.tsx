import "@testing-library/jest-dom/vitest";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import { type RecordCommentView } from "@weeklyreport/shared";
import type { ReactElement } from "react";

export const REVIEWER_ID = "22222222-2222-4222-8222-222222222222";

export const OWN_COMMENT: RecordCommentView = {
  id: "33333333-3333-4333-8333-333333333333",
  reviewerId: REVIEWER_ID,
  reviewerName: "Head Reviewer",
  text: "Please split this item.",
  createdAt: new Date("2026-07-01T10:00:00Z"),
};

export const OTHER_COMMENT: RecordCommentView = {
  ...OWN_COMMENT,
  id: "44444444-4444-4444-8444-444444444444",
  reviewerName: "Second Reviewer",
  text: "Another note.",
};

export function renderWithClient(ui: ReactElement): ReturnType<typeof render> {
  return render(<QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>);
}
