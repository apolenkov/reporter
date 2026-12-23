// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { SessionContext, type SessionState } from "../../../lib/auth/session-provider";
import { StaleDataNotice } from "./stale-data-notice";

const SESSION: SessionState = {
  user: null,
  organization: { shortName: "Demo", fullName: "Product Team", timeZone: "Europe/Moscow" },
  isLoading: false,
  isAuthenticated: true,
};

function renderNotice(updatedAt: string): void {
  render(
    <SessionContext.Provider value={SESSION}>
      <StaleDataNotice updatedAt={Date.parse(updatedAt)} retrying={false} onRetry={vi.fn()} />
    </SessionContext.Provider>,
  );
}

describe("StaleDataNotice", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("dates the data on the organization clock when UTC is still on that day", () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-23T21:30:00.000Z") });
    // Dec 24 00:30 in Moscow is "today"; 20:30Z was already yesterday there.
    renderNotice("2026-12-23T20:30:00.000Z");

    expect(screen.getByRole("status")).toHaveTextContent("Wed, Dec 23, 11:30 PM MSK");
  });

  it("shows the year of a moment from an earlier organization year", () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-23T09:00:00.000Z") });
    renderNotice("2025-12-30T21:30:00.000Z");

    expect(screen.getByRole("status")).toHaveTextContent("2025");
    expect(screen.getByRole("status")).toHaveTextContent("12:30 AM MSK");
  });
});
