// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("../../../../features/dashboard", () => ({
  DashboardPage: () => <div data-testid="dashboard-page" />,
}));

import { QueryWrapper } from "../../../../test-utils/query-wrapper";
import HeadDashboardPage from "./page";

describe("HeadDashboardPage", () => {
  it("renders the dashboard on a focusable main target", async () => {
    render(await HeadDashboardPage(), { wrapper: QueryWrapper });

    expect(screen.getByTestId("dashboard-page")).toBeInTheDocument();
    const main = screen.getByRole("main");
    expect(main).toHaveAttribute("id", "main-content");
    expect(main).toHaveAttribute("tabindex", "-1");
  });
});
