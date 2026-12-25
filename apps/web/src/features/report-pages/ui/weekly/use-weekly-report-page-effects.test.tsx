// @vitest-environment jsdom

import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SessionContext } from "../../../../shared/lib/auth/session-provider";
import {
  type ReportTitlePage,
  useCanonicalReportRedirect,
  useReportDocumentTitle,
} from "./use-weekly-report-page-effects";

const replace = vi.fn();
const address = { searchParams: new URLSearchParams() };
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace }),
  useSearchParams: () => address.searchParams,
}));

function sessionProvider(orgName: string | null) {
  return {
    user: { id: "u1", name: "Head", email: "head@example.test", role: "head" },
    organization: orgName
      ? { shortName: "ORG", fullName: orgName, timeZone: "Europe/Moscow" }
      : null,
    isLoading: false,
    isAuthenticated: true,
  } as const;
}

function renderWithSession(hook: () => void, orgName: string | null) {
  return renderHook(hook, {
    wrapper: ({ children }) => (
      <SessionContext.Provider value={sessionProvider(orgName)}>{children}</SessionContext.Provider>
    ),
  });
}

describe("useCanonicalReportRedirect", () => {
  beforeEach(() => {
    replace.mockReset();
    address.searchParams = new URLSearchParams();
  });

  const args = {
    enabled: true,
    reportId: undefined,
    resolvedReportId: "report-1",
    focusedAuthorId: "user name/кто",
    canonicalBasePath: "/head/report",
  };

  it("skips the redirect while the report id is already canonical", () => {
    renderHook(() => {
      useCanonicalReportRedirect({ ...args, reportId: "report-9" });
    });
    expect(replace).not.toHaveBeenCalled();
  });

  it("skips the redirect while the resolved id is unknown", () => {
    renderHook(() => {
      useCanonicalReportRedirect({ ...args, resolvedReportId: null });
    });
    expect(replace).not.toHaveBeenCalled();
  });

  it("redirects to the canonical report with the focused author id encoded", () => {
    renderHook(() => {
      useCanonicalReportRedirect(args);
    });
    expect(replace).toHaveBeenCalledWith(
      "/head/report/report-1?authorId=user+name%2F%D0%BA%D1%82%D0%BE",
      { scroll: false },
    );
  });

  it("preserves feedback deep-link parameters in the canonical redirect", () => {
    address.searchParams = new URLSearchParams({
      feedback: "feedback_123",
      feedbackUrl: "/reporter/report/report-1",
      agentationSession: "session_123",
      agentationAnnotation: "annotation_123",
    });
    renderHook(() => {
      useCanonicalReportRedirect(args);
    });
    expect(replace).toHaveBeenCalledWith(
      "/head/report/report-1?authorId=user+name%2F%D0%BA%D1%82%D0%BE&feedback=feedback_123&feedbackUrl=%2Freporter%2Freport%2Freport-1&agentationSession=session_123&agentationAnnotation=annotation_123",
      { scroll: false },
    );
  });

  it("preserves scope and archive view-state parameters in the canonical redirect", () => {
    address.searchParams = new URLSearchParams({ scope: "lead", archive: "1" });
    renderHook(() => {
      useCanonicalReportRedirect(args);
    });
    expect(replace).toHaveBeenCalledWith(
      "/head/report/report-1?authorId=user+name%2F%D0%BA%D1%82%D0%BE&scope=lead&archive=1",
      { scroll: false },
    );
  });

  it("preserves a mode deep-link parameter in the canonical redirect", () => {
    address.searchParams = new URLSearchParams({ mode: "slides" });
    renderHook(() => {
      useCanonicalReportRedirect(args);
    });
    expect(replace).toHaveBeenCalledWith(
      "/head/report/report-1?authorId=user+name%2F%D0%BA%D1%82%D0%BE&mode=slides",
      { scroll: false },
    );
  });

  it("preserves scalar feedback and omits a repeated focus parameter", () => {
    address.searchParams = new URLSearchParams(
      "feedback=feedback_123&agentationAnnotation=first&agentationAnnotation=second",
    );

    renderHook(() => {
      useCanonicalReportRedirect(args);
    });

    expect(replace).toHaveBeenCalledWith(
      "/head/report/report-1?authorId=user+name%2F%D0%BA%D1%82%D0%BE&feedback=feedback_123",
      { scroll: false },
    );
  });

  it("omits the author query when no author is focused", () => {
    renderHook(() => {
      useCanonicalReportRedirect({ ...args, focusedAuthorId: null });
    });
    expect(replace).toHaveBeenCalledWith("/head/report/report-1", {
      scroll: false,
    });
  });

  it("does nothing while disabled", () => {
    renderHook(() => {
      useCanonicalReportRedirect({ ...args, enabled: false });
    });
    expect(replace).not.toHaveBeenCalled();
  });
});

describe("useReportDocumentTitle", () => {
  afterEach(() => {
    document.title = "";
  });

  it("writes the UTC period label with the session organization brand", () => {
    renderWithSession(() => {
      useReportDocumentTitle({
        periodStart: new Date("2026-04-14T00:00:00.000Z"),
        periodEnd: new Date("2026-04-20T00:00:00.000Z"),
      });
    }, "Example Software Department");
    expect(document.title).toContain("Week 16");
    expect(document.title).toContain("Example Software Department");
    expect(document.title).not.toContain("WeeklyReport");
  });

  it("falls back to the neutral placeholder brand when organization is absent", () => {
    renderWithSession(() => {
      useReportDocumentTitle({
        periodStart: new Date("2026-04-14T00:00:00.000Z"),
        periodEnd: new Date("2026-04-20T00:00:00.000Z"),
      });
    }, null);
    expect(document.title).toContain("· Organization");
  });

  it("leaves the title untouched when the period bounds are not real Dates", () => {
    document.title = "Existing title";
    renderWithSession(() => {
      useReportDocumentTitle({ periodStart: "2026-04-14", periodEnd: 5 });
    }, "Example Software Department");
    expect(document.title).toBe("Existing title");
  });

  it("restores the previous title on cleanup", () => {
    document.title = "Previous title";
    const { unmount } = renderWithSession(() => {
      useReportDocumentTitle({
        periodStart: new Date("2026-04-14T00:00:00.000Z"),
        periodEnd: new Date("2026-04-20T00:00:00.000Z"),
      });
    }, "Example Software Department");
    expect(document.title).toContain("Week 16");
    unmount();
    expect(document.title).toBe("Previous title");
  });
});

describe("tab titles of one week", () => {
  const week = {
    periodStart: new Date("2026-04-14T00:00:00.000Z"),
    periodEnd: new Date("2026-04-20T00:00:00.000Z"),
  };

  afterEach(() => {
    document.title = "";
  });

  it.each([
    ["latest", "Current report"],
    ["report", "Summary report"],
    ["headReport", "Department report"],
  ] as const)("names the %s page in the tab", (page: ReportTitlePage, expected: string) => {
    renderWithSession(() => {
      useReportDocumentTitle(week, page);
    }, "Example Software Department");

    expect(document.title).toMatch(
      new RegExp(`^Week 16, .+ · ${expected} · Example Software Department$`, "u"),
    );
  });

  it("gives the current report and the report of the week different tab titles", () => {
    const current = renderWithSession(() => {
      useReportDocumentTitle(week, "latest");
    }, "Example Software Department");
    const currentTitle = document.title;
    current.unmount();

    renderWithSession(() => {
      useReportDocumentTitle(week, "report");
    }, "Example Software Department");

    expect(document.title).not.toBe(currentTitle);
  });
});
