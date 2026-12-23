// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { SessionContext, type SessionState } from "../../../../shared/lib/auth/session-provider";
import { type FeedbackCardItem, FeedbackRecordCard } from "../feedback-record-card";

const SESSION: SessionState = {
  user: null,
  organization: { shortName: "Demo", fullName: "Product Team", timeZone: "Europe/Moscow" },
  isLoading: false,
  isAuthenticated: true,
};

// Both moments fall on the next day in Moscow than in UTC.
const ITEM: FeedbackCardItem = {
  id: "legacy-1",
  type: "change",
  status: "open",
  url: "/reporter/report/report-1",
  message: "Move the action closer to the field",
  authorName: "Lead User",
  authorUserId: "lead-user",
  createdAt: new Date("2025-12-30T21:30:00.000Z"),
  updatedAt: new Date("2025-12-30T21:30:00.000Z"),
  viewport: "1440x900",
  annotations: [],
  source: "legacy",
  capabilities: {
    editOriginal: false,
    triage: false,
    reply: false,
    dismiss: false,
    delete: false,
  },
  thread: [
    {
      id: "message-1",
      role: "human",
      content: "I can reproduce this.",
      timestamp: "2025-12-31T21:30:00.000Z",
      authorUserId: "reviewer-user",
    },
  ],
  agentationContext: null,
};

describe("feedback record moments", () => {
  it("dates the record and its replies on the organization clock with the zone", () => {
    render(
      <SessionContext.Provider value={SESSION}>
        <FeedbackRecordCard item={ITEM} onChangeStatus={vi.fn()} />
      </SessionContext.Provider>,
    );
    expect(screen.getByText(/Wed, Dec 31, 2025, 12:30\sAM MSK/)).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: "Details" }));

    expect(screen.getByText(/Jan 1, (2026, )?12:30\sAM MSK/)).toBeVisible();
  });
});
