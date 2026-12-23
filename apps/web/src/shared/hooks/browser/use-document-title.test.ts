// @vitest-environment jsdom

import { renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import { useDocumentTitle } from "./use-document-title";

describe("useDocumentTitle", () => {
  beforeEach(() => {
    document.title = "Summary report";
  });

  it("puts the period back after the router rewrites the route title", async () => {
    renderHook(() => {
      useDocumentTitle("Week 16");
    });
    expect(document.title).toBe("Week 16");

    document.title = "Summary report";
    await waitFor(() => {
      expect(document.title).toBe("Week 16");
    });
  });

  it("returns the latest route title on unmount", async () => {
    const { unmount } = renderHook(() => {
      useDocumentTitle("Week 16");
    });
    document.title = "Department report";
    await waitFor(() => {
      expect(document.title).toBe("Week 16");
    });

    unmount();
    expect(document.title).toBe("Department report");
  });

  it("does not overwrite the title of the next page", () => {
    const { unmount } = renderHook(() => {
      useDocumentTitle("Week 16");
    });
    document.title = "History";
    unmount();
    expect(document.title).toBe("History");
  });

  it("leaves the route title alone until the period is known", () => {
    renderHook(() => {
      useDocumentTitle(null);
    });
    expect(document.title).toBe("Summary report");
  });
});
