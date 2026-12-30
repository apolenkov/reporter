import { act, waitFor } from "@testing-library/react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { logClientError } from "../../../../../../shared/lib/errors/client-error-reporting";
import {
  makeSection,
  OTHER_USER_ID,
  PINNED_REPORT_ID,
  REPORT_ID,
  SECTION_ID,
  USER_ID,
} from "./use-lead-form-data.fixture";
import {
  makeSession,
  renderData,
  retryRequiredRead,
  VISIBILITY_KEY,
} from "./use-lead-form-data.fixtures";

const navState: {
  replace: ReturnType<typeof vi.fn>;
  searchParams: URLSearchParams;
} = {
  replace: vi.fn(),
  searchParams: new URLSearchParams(),
};

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: navState.replace, push: vi.fn() }),
  useSearchParams: () => navState.searchParams,
}));

vi.mock("sonner", () => ({
  toast: { error: vi.fn(), success: vi.fn() },
}));

vi.mock("../../../../../../shared/lib/errors/client-error-reporting", async (importOriginal) => ({
  ...(await importOriginal<
    typeof import("../../../../../../shared/lib/errors/client-error-reporting")
  >()),
  logClientError: vi.fn(),
}));

// jsdom in this test environment does not expose window.localStorage, so the
// persisted-visibility path is exercised against an in-memory Storage stub
// (same recipe as use-record-visibility.test.ts).
function installStorageStub(): void {
  const store = new Map<string, string>();
  const stub: Storage = {
    get length() {
      return store.size;
    },
    clear: () => {
      store.clear();
    },
    getItem: (k: string) => store.get(k) ?? null,
    key: (i: number) => [...store.keys()][i] ?? null,
    removeItem: (k: string) => {
      store.delete(k);
    },
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
  };
  vi.stubGlobal("localStorage", stub);
  Object.defineProperty(window, "localStorage", {
    value: stub,
    configurable: true,
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  installStorageStub();
  navState.replace = vi.fn();
  navState.searchParams = new URLSearchParams();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("useLeadFormData — query enablement", () => {
  it("does not fetch byPeriod while the session is loading", async () => {
    const { result, byPeriodSpy } = renderData({
      session: makeSession({
        user: null,
        isLoading: true,
        isAuthenticated: false,
      }),
    });

    await waitFor(() => {
      expect(result.current.activeReportId).toBe(REPORT_ID);
    });
    expect(byPeriodSpy).not.toHaveBeenCalled();
    expect(result.current.byPeriodData).toBeUndefined();
  });

  it("does not fetch byPeriod for a head-like session", async () => {
    const { result, byPeriodSpy } = renderData({
      session: makeSession({
        user: {
          id: USER_ID,
          name: "Test Head",
          email: "head@example.com",
          role: "head",
        },
      }),
    });

    await waitFor(() => {
      expect(result.current.activeReportId).toBe(REPORT_ID);
    });
    expect(byPeriodSpy).not.toHaveBeenCalled();
    expect(result.current.awaitingRoleRedirect).toBe(true);
  });

  it("does not fetch byPeriod when no report is resolvable", async () => {
    const { result, byPeriodSpy } = renderData({ active: null });

    await waitFor(() => {
      expect(result.current.activeData).toBeNull();
    });
    expect(result.current.targetReportId).toBeNull();
    expect(byPeriodSpy).not.toHaveBeenCalled();
  });

  it("prefers the pinned route report id over the active period", async () => {
    const { result, byPeriodSpy } = renderData({
      pinnedReportId: PINNED_REPORT_ID,
    });

    await waitFor(() => {
      expect(byPeriodSpy).toHaveBeenCalledWith({ reportId: PINNED_REPORT_ID });
    });
    expect(result.current.targetReportId).toBe(PINNED_REPORT_ID);
    await waitFor(() => {
      expect(result.current.sectionIdForActions).toBe(SECTION_ID);
    });
  });

  it("exposes the primary-read error and keeps it during an in-flight retry", async () => {
    let shouldFail = true;
    let resolveRetry!: (value: unknown) => void;
    const retryPromise = new Promise<unknown>((resolve) => {
      resolveRetry = resolve;
    });
    const { result, byPeriodSpy } = renderData({
      byPeriodQueryFn: () => {
        if (shouldFail) return Promise.reject(new Error("section unavailable"));
        return retryPromise;
      },
    });

    await waitFor(() => {
      expect(result.current.readState.status).toBe("error");
    });
    expect(result.current.byPeriodData).toBeUndefined();
    expect(result.current.readState).not.toMatchObject({ isRetrying: true });

    shouldFail = false;
    let retry!: Promise<unknown>;
    let duplicateRetry!: Promise<unknown>;
    act(() => {
      retry = retryRequiredRead(result.current.readState);
      duplicateRetry = retryRequiredRead(result.current.readState);
    });
    expect(duplicateRetry).toBe(retry);
    await waitFor(() => {
      expect(result.current.readState.status).toBe("error");
      expect(result.current.readState).toMatchObject({ isRetrying: true });
    });
    expect(byPeriodSpy).toHaveBeenCalledTimes(2);

    resolveRetry({
      section: makeSection(),
      readOnly: false,
      canRequestReopen: false,
      publishedLineage: { itemStableIds: [], decisionStableIds: [] },
    });
    await act(async () => {
      await retry;
    });
    await waitFor(() => {
      expect(result.current.readState.status).toBe("ready");
      expect(result.current.readState).not.toMatchObject({ isRetrying: true });
      expect(result.current.byPeriodData).toBeDefined();
    });
    expect(logClientError).toHaveBeenCalledTimes(1);
  });

  it("keeps the primary-read error after a retry fails again", async () => {
    const byPeriodQueryFn = vi.fn(() => Promise.reject(new Error("section still unavailable")));
    const { result, byPeriodSpy } = renderData({ byPeriodQueryFn });

    await waitFor(() => {
      expect(result.current.readState.status).toBe("error");
    });
    await act(async () => {
      await retryRequiredRead(result.current.readState);
    });

    await waitFor(() => {
      expect(result.current.readState.status).toBe("error");
      expect(result.current.readState).not.toMatchObject({ isRetrying: true });
    });
    expect(byPeriodSpy).toHaveBeenCalledTimes(2);
    expect(logClientError).toHaveBeenCalledTimes(2);
  });
});

describe("useLeadFormData — full-content gating", () => {
  it("issues no crossAuthorContent fetch in the default Mine state", async () => {
    const { result, contentSpy } = renderData();

    await waitFor(() => {
      expect(result.current.visibilityHydrated).toBe(true);
    });
    expect(result.current.isEveryone).toBe(false);
    expect(contentSpy).not.toHaveBeenCalled();
  });

  it("fetches crossAuthorContent once hydrated Everyone on an own deck", async () => {
    window.localStorage.setItem(VISIBILITY_KEY, "everyone");
    const { result, contentSpy } = renderData();

    await waitFor(() => {
      expect(contentSpy).toHaveBeenCalledWith({ reportId: REPORT_ID });
    });
    expect(result.current.isEveryone).toBe(true);
    expect(result.current.toolbarVisibility).toBe("everyone");
  });

  it("never fetches crossAuthorContent on a foreign slides deck", async () => {
    window.localStorage.setItem(VISIBILITY_KEY, "everyone");
    navState.searchParams = new URLSearchParams(`authorId=${OTHER_USER_ID}`);
    const { result, contentSpy } = renderData({ isSlidesMode: true });

    await waitFor(() => {
      expect(result.current.visibilityHydrated).toBe(true);
    });
    expect(result.current.isForeignSlidesDeck).toBe(true);
    expect(result.current.recordVisibility).toBe("everyone");
    expect(result.current.toolbarVisibility).toBe("mine");
    expect(contentSpy).not.toHaveBeenCalled();
  });

  it("treats a repeated slides author as absent", async () => {
    window.localStorage.setItem(VISIBILITY_KEY, "everyone");
    navState.searchParams = new URLSearchParams(`authorId=${OTHER_USER_ID}&authorId=${USER_ID}`);
    const { result, contentSpy } = renderData({ isSlidesMode: true });

    await waitFor(() => {
      expect(contentSpy).toHaveBeenCalledWith({ reportId: REPORT_ID });
    });
    expect(result.current.isForeignSlidesDeck).toBe(false);
    expect(result.current.toolbarVisibility).toBe("everyone");
  });
});

describe("useLeadFormData — foreign-content purge guard", () => {
  it("purges cached content on leaving Everyone and re-fetches on return", async () => {
    window.localStorage.setItem(VISIBILITY_KEY, "everyone");
    const { result, contentSpy, qc } = renderData();

    await waitFor(() => {
      expect(contentSpy).toHaveBeenCalled();
    });
    const removeSpy = vi.spyOn(qc, "removeQueries");

    act(() => {
      result.current.setRecordVisibility("mine");
    });

    await waitFor(() => {
      expect(removeSpy).toHaveBeenCalledWith({
        queryKey: [["leadForm", "crossAuthorContent"]],
      });
    });

    contentSpy.mockClear();
    act(() => {
      result.current.setRecordVisibility("everyone");
    });
    await waitFor(() => {
      expect(contentSpy).toHaveBeenCalledWith({ reportId: REPORT_ID });
    });
  });

  it("purges cached content unconditionally on identity change", async () => {
    const { result, qc, sessionHolder, rerender } = renderData();

    await waitFor(() => {
      expect(result.current.visibilityHydrated).toBe(true);
    });
    const removeSpy = vi.spyOn(qc, "removeQueries");
    removeSpy.mockClear();

    sessionHolder.current = makeSession({}, OTHER_USER_ID);
    rerender();

    await waitFor(() => {
      expect(removeSpy).toHaveBeenCalledWith({
        queryKey: [["leadForm", "crossAuthorContent"]],
      });
    });
  });
});

describe("useLeadFormData — redirects", () => {
  it("replaces the bare route with the canonical addressed URL", async () => {
    renderData({ redirectToCanonical: true });

    await waitFor(() => {
      expect(navState.replace).toHaveBeenCalledWith(`/reporter/report/${REPORT_ID}`);
    });
  });

  it("preserves slides mode in the canonical redirect", async () => {
    renderData({ redirectToCanonical: true, isSlidesMode: true });

    await waitFor(() => {
      expect(navState.replace).toHaveBeenCalledWith(`/reporter/report/${REPORT_ID}?mode=slides`);
    });
  });

  it("retains the slide when addressing the active week", async () => {
    navState.searchParams = new URLSearchParams("mode=slides&slide=3");
    renderData({ redirectToCanonical: true, isSlidesMode: true });
    await waitFor(() => {
      expect(navState.replace).toHaveBeenCalledWith(
        `/reporter/report/${REPORT_ID}?slide=3&mode=slides`,
      );
    });
  });

  it("preserves feedback deep-link parameters in the canonical redirect", async () => {
    navState.searchParams = new URLSearchParams({
      feedback: "feedback_123",
      feedbackUrl: "/reporter/report",
      agentationSession: "session_123",
      agentationAnnotation: "annotation_123",
    });
    renderData({ redirectToCanonical: true });

    await waitFor(() => {
      expect(navState.replace).toHaveBeenCalledWith(
        `/reporter/report/${REPORT_ID}?feedback=feedback_123&feedbackUrl=%2Freporter%2Freport&agentationSession=session_123&agentationAnnotation=annotation_123`,
      );
    });
  });

  it("omits repeated feedback parameters from the canonical redirect", async () => {
    navState.searchParams = new URLSearchParams(
      "feedback=first&feedback=second&agentationSession=session_123",
    );
    renderData({ redirectToCanonical: true });

    await waitFor(() => {
      expect(navState.replace).toHaveBeenCalledWith(
        `/reporter/report/${REPORT_ID}?agentationSession=session_123`,
      );
    });
  });

  it("does not redirect when the route is already addressed", async () => {
    const { result } = renderData({
      pinnedReportId: PINNED_REPORT_ID,
      redirectToCanonical: false,
    });

    await waitFor(() => {
      expect(result.current.activeReportId).toBe(REPORT_ID);
    });
    expect(navState.replace).not.toHaveBeenCalled();
  });

  it("routes a head-like session away from the lead form", async () => {
    renderData({
      session: makeSession({
        user: {
          id: USER_ID,
          name: "Test Head",
          email: "head@example.com",
          role: "head",
        },
      }),
    });

    await waitFor(() => {
      expect(navState.replace).toHaveBeenCalledWith("/head/dashboard");
    });
  });

  it("routes a head-like session to the addressed head report when pinned", async () => {
    renderData({
      pinnedReportId: PINNED_REPORT_ID,
      session: makeSession({
        user: {
          id: USER_ID,
          name: "Test Admin",
          email: "admin@example.com",
          role: "admin",
        },
      }),
    });

    await waitFor(() => {
      expect(navState.replace).toHaveBeenCalledWith(
        `/head/report/${encodeURIComponent(PINNED_REPORT_ID)}`,
      );
    });
  });

  it("omits repeated author and feedback parameters from a head redirect", async () => {
    navState.searchParams = new URLSearchParams(
      `authorId=${OTHER_USER_ID}&authorId=${USER_ID}&feedback=first&feedback=second`,
    );
    renderData({
      pinnedReportId: PINNED_REPORT_ID,
      session: makeSession({
        user: {
          id: USER_ID,
          name: "Test Head",
          email: "head@example.com",
          role: "head",
        },
      }),
    });

    await waitFor(() => {
      expect(navState.replace).toHaveBeenCalledWith(
        `/head/report/${encodeURIComponent(PINNED_REPORT_ID)}`,
      );
    });
  });
});

describe("useLeadFormData — auxiliary query failure surfacing", () => {
  it("turns a failed view-settings load into a failed read, without a toast", async () => {
    const { result } = renderData({ queryFailures: { viewSettings: true } });

    await waitFor(() => {
      expect(result.current.readState.status).toBe("error");
    });
    expect(toast.error).not.toHaveBeenCalled();
    expect(logClientError).toHaveBeenCalledWith(
      "leadForm.viewSettings.load_failed",
      expect.objectContaining({ message: "view settings failed" }),
      expect.objectContaining({
        component: "LeadForm",
        procedure: "leadForm.viewSettings",
      }),
    );
  });

  it("turns a failed cross-authors load into a failed read, without a toast", async () => {
    const { result } = renderData({ queryFailures: { crossAuthors: true } });

    await waitFor(() => {
      expect(result.current.readState.status).toBe("error");
    });
    expect(toast.error).not.toHaveBeenCalled();
    expect(logClientError).toHaveBeenCalledWith(
      "leadForm.crossAuthors.load_failed",
      expect.objectContaining({ message: "cross authors failed" }),
      expect.objectContaining({
        component: "LeadForm",
        procedure: "leadForm.crossAuthors",
      }),
    );
  });
});
