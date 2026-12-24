// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";

import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from "vitest";

import { SessionContext, type SessionState } from "../../../../shared/lib/auth/session-provider";
import { ProductFeedbackPage } from "../product-feedback-page";

// The page must raise no notification for a failed first load: the mocked
// module makes that observable, while the real inbox hook stays in place.
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const session: SessionState = {
  user: { id: "admin-user", name: "Admin User", email: "admin@example.test", role: "admin" },
  organization: null,
  isLoading: false,
  isAuthenticated: true,
};

const fetchMock = vi.fn<typeof fetch>();

function spyOnConsoleError(): MockInstance<typeof console.error> {
  return vi.spyOn(console, "error").mockImplementation(() => undefined);
}

function inboxLogMessages(spy: MockInstance<typeof console.error>): string[] {
  return spy.mock.calls
    .map(([first]) => String(first))
    .filter((message) => message.includes("feedback.inbox.load_failed"));
}

beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockResolvedValue({ ok: false, json: () => Promise.resolve({}) } as Response);
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function renderPage(): void {
  render(
    <SessionContext.Provider value={session}>
      <ProductFeedbackPage />
    </SessionContext.Provider>,
  );
}

describe("ProductFeedbackPage first load failure", () => {
  it("shows one error block with a retry, logs the failure once and raises no toast", async () => {
    const logError = spyOnConsoleError();
    renderPage();

    const alerts = await screen.findAllByRole("alert");
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toHaveTextContent("Feedback is unavailable. Please try again.");
    expect(toast.error).not.toHaveBeenCalled();
    expect(inboxLogMessages(logError)).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("adds no further notification on a failed Retry, logging that attempt once too", async () => {
    const logError = spyOnConsoleError();
    renderPage();
    await screen.findByRole("alert");

    fireEvent.click(screen.getByRole("button", { name: "Retry" }));

    await waitFor(() => {
      expect(inboxLogMessages(logError)).toHaveLength(2);
    });
    expect(toast.error).not.toHaveBeenCalled();
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
