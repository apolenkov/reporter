// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";

import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { SessionUser } from "../../../shared/lib/auth/session-provider";
import { useSession } from "../../../shared/lib/auth/session-provider";
import { ProductFeedbackPage } from "./product-feedback-page";

const { changeStatus, useProductFeedbackInbox } = vi.hoisted(() => ({
  changeStatus: vi.fn(() => Promise.resolve()),
  useProductFeedbackInbox: vi.fn(),
}));

const pageFeedback = {
  id: "feedback-1",
  projectName: "weekly-report",
  type: "bug",
  message: "The row is difficult to read",
  status: "open",
  url: "/reporter/report/report-1",
  urlPattern: null,
  authorName: "Lead User",
  authorEmail: "lead@example.test",
  authorUserId: "lead-user",
  authorReportingGroupId: "group-1",
  viewport: "1440x900",
  userAgent: "test",
  clientId: "client-one",
  resolvedAt: null,
  createdAt: new Date("2026-09-03T08:00:00Z"),
  updatedAt: new Date("2026-09-03T08:00:00Z"),
  annotations: [],
  screenshotUrl: null,
  screenshotRegion: null,
  diagnostics: null,
  source: "legacy",
  capabilities: {
    editOriginal: true,
    triage: false,
    reply: false,
    dismiss: false,
    delete: false,
  },
  thread: [],
  agentationContext: null,
} as const;

const inboxState = {
  status: "all",
  setStatus: vi.fn(),
  type: "all",
  setType: vi.fn(),
  search: "",
  setSearch: vi.fn(),
  items: [pageFeedback],
  loadedCount: 1,
  total: 1,
  hasMore: false,
  view: "ready",
  stale: null as { readonly updatedAt: number; readonly retrying: boolean } | null,
  refresh: vi.fn(() => Promise.resolve()),
  changeStatus,
  editOriginal: vi.fn(() => Promise.resolve()),
  reply: vi.fn(() => Promise.resolve()),
  dismiss: vi.fn(() => Promise.resolve()),
  deleteFeedback: vi.fn(() => Promise.resolve()),
};

useProductFeedbackInbox.mockReturnValue(inboxState);

vi.mock("../model/use-product-feedback-inbox", () => ({
  useProductFeedbackInbox,
}));
vi.mock("../../../shared/lib/auth/session-provider", () => ({
  useSession: vi.fn(),
  useOrganizationTimeZone: () => "UTC",
}));

const mockedSession = vi.mocked(useSession);

function setRole(role: SessionUser["role"]): void {
  mockedSession.mockReturnValue({
    user: {
      id: `${role}-user`,
      name: `${role} user`,
      email: `${role}@example.test`,
      role,
    },
    organization: null,
    isLoading: false,
    isAuthenticated: true,
  });
  useProductFeedbackInbox.mockReturnValue({
    ...inboxState,
    items: [
      {
        ...pageFeedback,
        capabilities: {
          editOriginal: role === "lead",
          triage: role === "head" || role === "admin",
          reply: role !== "viewer",
          dismiss: role === "head" || role === "admin",
          delete: role === "admin",
        },
      },
    ],
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  useProductFeedbackInbox.mockReturnValue(inboxState);
});

describe("ProductFeedbackPage role controls", () => {
  it.each(["lead", "viewer"] as const)("keeps status triage server-scoped for %s", (role) => {
    setRole(role);
    render(<ProductFeedbackPage />);
    expect(screen.getByText("Your feedback", { exact: false })).toBeInTheDocument();
    expect(screen.queryByLabelText(/Status for feedback/)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Delete" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.getByText("Legacy feedback")).toBeInTheDocument();
    expect(screen.getByRole("searchbox", { name: "Search" })).toHaveAttribute(
      "name",
      "feedbackSearch",
    );
    expect(screen.getByRole("combobox", { name: "Status" })).toHaveAttribute(
      "name",
      "feedbackStatus",
    );
    expect(screen.getByRole("combobox", { name: "Type" })).toHaveAttribute("name", "feedbackType");
  });

  it("lets head triage group feedback without delete", () => {
    setRole("head");
    render(<ProductFeedbackPage />);
    expect(screen.getByText(/Your reporting group/)).toBeInTheDocument();
    expect(screen.getByLabelText(/Status for feedback/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Delete" })).toBeNull();
  });

  it("lets admin triage global feedback with capability-scoped delete", () => {
    setRole("admin");
    render(<ProductFeedbackPage />);
    expect(screen.getByText(/All Weekly Report feedback/)).toBeInTheDocument();
    expect(screen.getByLabelText(/Status for feedback/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Delete" })).toBeInTheDocument();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("opens captured annotation evidence without navigation", () => {
    setRole("admin");
    useProductFeedbackInbox.mockReturnValue({
      ...inboxState,
      items: [
        {
          ...pageFeedback,
          annotations: [{ id: "annotation-1" }],
          screenshotUrl: "data:image/png;base64,AAAA",
          screenshotRegion: {
            xPct: 0.1,
            yPct: 0.2,
            wPct: 0.3,
            hPct: 0.4,
          },
          diagnostics: {
            console: [
              {
                level: "error",
                message: "Example console failure",
                timestamp: "2026-09-03T08:00:00Z",
              },
            ],
            network: [],
          },
        },
      ],
    });

    render(<ProductFeedbackPage />);

    expect(screen.getByText("Legacy feedback")).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", {
        name: "Details",
      }),
    );

    expect(
      screen.getByRole("img", {
        name: "Page screenshot captured with this annotation",
      }),
    ).toHaveAttribute("src", "data:image/png;base64,AAAA");
    expect(screen.getByLabelText("Annotated region")).toHaveStyle({
      height: "40%",
      left: "10%",
      top: "20%",
      width: "30%",
    });
    expect(screen.getByRole("img", { name: "Annotated region" })).toBeInTheDocument();
    expect(
      // Positional contract: a later parameter is the one read, so this slot cannot be dropped.
      screen.getByText((_content, element) => {
        return element?.tagName === "LI" && element.textContent.includes("Example console failure");
      }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("does not expose navigation for an old annotation without capture", () => {
    setRole("admin");
    useProductFeedbackInbox.mockReturnValue({
      ...inboxState,
      items: [
        {
          ...pageFeedback,
          annotations: [{ id: "annotation-1" }],
        },
      ],
    });

    render(<ProductFeedbackPage />);

    expect(screen.queryByRole("link")).toBeNull();
  });

  it("keeps Agentation feedback entirely in the inbox", () => {
    setRole("admin");
    useProductFeedbackInbox.mockReturnValue({
      ...inboxState,
      items: [
        {
          ...pageFeedback,
          id: "agentation-1",
          source: "agentation" as const,
          annotations: [{ id: "annotation-1" }],
          agentationSessionId: "session-1",
          agentationAnnotationId: "annotation-1",
        },
      ],
    });

    render(<ProductFeedbackPage />);

    expect(screen.getByText("Agentation")).toBeInTheDocument();
    expect(screen.queryByRole("link")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Details" }));
    expect(screen.getByText("session-1")).toBeInTheDocument();
    expect(screen.getByText("annotation-1")).toBeInTheDocument();
  });
});

describe("ProductFeedbackPage inbox states", () => {
  it("shows the loading placeholder while the inbox loads", () => {
    setRole("lead");
    useProductFeedbackInbox.mockReturnValue({
      ...inboxState,
      view: "loading",
      items: [],
    });

    render(<ProductFeedbackPage />);

    expect(screen.getByText(/Loading feedback/)).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByText("No feedback yet")).toBeNull();
    expect(screen.queryByText("The row is difficult to read")).toBeNull();
  });

  it("surfaces an alert and retries via inbox.refresh on error", () => {
    setRole("lead");
    useProductFeedbackInbox.mockReturnValue({
      ...inboxState,
      view: "error",
      items: [],
    });

    render(<ProductFeedbackPage />);

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Feedback is unavailable. Please try again.",
    );
    expect(screen.queryByText("The row is difficult to read")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Retry" }));

    expect(inboxState.refresh).toHaveBeenCalledTimes(1);
  });

  it("keeps loaded records with a stale notice on a failed refresh", () => {
    setRole("lead");
    useProductFeedbackInbox.mockReturnValue({
      ...inboxState,
      stale: { updatedAt: Date.parse("2026-09-03T08:00:00Z"), retrying: false },
    });

    render(<ProductFeedbackPage />);

    expect(screen.getByText("Legacy feedback")).toBeInTheDocument();
    expect(
      screen.queryByText("Feedback is unavailable. Please try again."),
    ).not.toBeInTheDocument();
    const notice = screen.getByTestId("stale-data-notice");
    expect(within(notice).getByRole("status")).toHaveTextContent(/\d{1,2}:\d{2}/u);
    fireEvent.click(within(notice).getByRole("button", { name: "Retry" }));
    expect(inboxState.refresh).toHaveBeenCalledTimes(1);
  });

  it("shows the no-records empty state with the annotation hint when no filters are set", () => {
    setRole("lead");
    useProductFeedbackInbox.mockReturnValue({
      ...inboxState,
      view: "empty",
      items: [],
      loadedCount: 0,
      total: 0,
    });

    render(<ProductFeedbackPage />);

    expect(screen.getByText("No feedback yet")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Mark elements on the page with the annotation tool — the note will appear here.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Reset filters" })).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByText("The row is difficult to read")).toBeNull();
  });

  it("shows a no-match state with a filter reset when loaded records are filtered out", () => {
    setRole("lead");
    useProductFeedbackInbox.mockReturnValue({
      ...inboxState,
      view: "empty",
      items: [],
      loadedCount: 1,
      total: 1,
    });

    render(<ProductFeedbackPage />);

    expect(screen.getByText("Nothing found")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Reset filters" }));
    expect(inboxState.setSearch).toHaveBeenCalledWith("");
    expect(inboxState.setStatus).toHaveBeenCalledWith("all");
    expect(inboxState.setType).toHaveBeenCalledWith("all");
  });

  it("describes the annotation hint without promising a screenshot", () => {
    setRole("lead");
    useProductFeedbackInbox.mockReturnValue({
      ...inboxState,
      view: "empty",
      items: [],
      loadedCount: 0,
      total: 0,
    });

    render(<ProductFeedbackPage />);

    expect(screen.getByText(/Mark elements, text, or page areas/i)).toBeInTheDocument();
    expect(screen.queryByText(/screenshot/i)).toBeNull();
    expect(
      screen.getByText(
        "Mark elements on the page with the annotation tool — the note will appear here.",
      ),
    ).toBeInTheDocument();
  });

  it("announces the bounded slice when more feedback exists than loaded", () => {
    setRole("lead");
    useProductFeedbackInbox.mockReturnValue({
      ...inboxState,
      loadedCount: 100,
      total: 150,
      hasMore: true,
    });

    render(<ProductFeedbackPage />);

    expect(
      screen.getByText(
        "Showing the newest 100 of 150 feedback items. Search and filters apply to these loaded items.",
      ),
    ).toBeInTheDocument();
  });

  it("hides the slice notice while keeping the loaded-scope empty copy", () => {
    setRole("lead");
    useProductFeedbackInbox.mockReturnValue({
      ...inboxState,
      view: "empty",
      items: [],
      loadedCount: 100,
      total: 150,
      hasMore: true,
    });

    render(<ProductFeedbackPage />);

    expect(
      screen.getByText(
        "Showing the newest 100 of 150 feedback items. Search and filters apply to these loaded items.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("Nothing found")).toBeInTheDocument();
  });
});

describe("ProductFeedbackPage readability", () => {
  it("keeps the Search placeholder on the shared AA token and caps the intro measure (R65, R18)", () => {
    setRole("admin");
    render(<ProductFeedbackPage />);

    expect(screen.getByRole("searchbox", { name: "Search" })).toHaveClass(
      "placeholder:text-muted-foreground",
    );
    expect(screen.getByText(/Mark elements, text, or page areas/i)).toHaveClass("max-w-[65ch]");
  });
});
