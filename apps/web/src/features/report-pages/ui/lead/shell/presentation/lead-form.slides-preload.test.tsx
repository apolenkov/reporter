// @vitest-environment jsdom

import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { REPORT_ID, Wrapper } from "../tests/lead-status-overview.fixtures";

const preload = vi.hoisted(() => vi.fn());
vi.mock("../../../../../slides", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../../../../slides")>()),
  useSlidesPreload: preload,
}));
vi.mock("next/navigation", () => ({
  usePathname: () => "/reporter/report",
  useRouter: () => ({ replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

const { LeadForm } = await import("../lead-form-unfinished-save/lead-form");

describe("LeadForm on the overview", () => {
  it("waits for the weekly report before fetching the reporter's slides", async () => {
    render(
      <Wrapper>
        <LeadForm mode="overview" reportId={REPORT_ID} />
      </Wrapper>,
    );
    expect(preload).not.toHaveBeenCalledWith("lead", true);
    await screen.findByTestId("overview-save-state");
    expect(preload).toHaveBeenCalledWith("lead", true);
  });
});
