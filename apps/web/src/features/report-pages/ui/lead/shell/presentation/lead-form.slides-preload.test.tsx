// @vitest-environment jsdom

import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const useSlidesPreload = vi.fn();

vi.mock("../../../../../slides", () => ({
  LeadSlidesClient: () => null,
  useSlidesPreload: (audience: string) => {
    useSlidesPreload(audience);
  },
}));
vi.mock("../lead-status-overview-2/lead-status-overview", () => ({
  LeadStatusOverview: () => <p>Report overview</p>,
}));

const { LeadForm } = await import("../lead-form-unfinished-save/lead-form");

describe("LeadForm on the overview", () => {
  it("fetches the reporter's slides before the reader opens them", () => {
    render(<LeadForm mode="overview" reportId="report-1" />);

    expect(screen.getByText("Report overview")).toBeDefined();
    expect(useSlidesPreload).toHaveBeenCalledWith("lead");
  });
});
