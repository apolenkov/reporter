// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { PageStaleContext } from "../../../../shared/ui/feedback/stale-data/page-stale";
import { QuietStaleLine } from "../../../../shared/ui/feedback/stale-data/quiet-stale-line";

const STALE = { updatedAt: Date.now(), retrying: false };

describe("a part that alone was not refreshed", () => {
  it.each([
    ["says so by itself", false, 1],
    ["is quiet under the page notice", true, 0],
  ])("%s", (_name, pageStale, lines) => {
    render(
      <PageStaleContext.Provider value={pageStale}>
        <QuietStaleLine stale={STALE} onRetry={vi.fn()} />
      </PageStaleContext.Provider>,
    );
    expect(screen.queryAllByTestId("stale-data-line")).toHaveLength(lines);
  });
});
