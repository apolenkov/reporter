// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render as testingRender, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("../../../lib/runtime/web-env", () => ({
  webEnv: { devRoleSwitcher: vi.fn(() => false) },
}));

import { NavRightRail } from "./nav-right-rail";

function render(element: ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return testingRender(<QueryClientProvider client={queryClient}>{element}</QueryClientProvider>);
}

const RESPONSIVE_GEOMETRY = [
  "h-[var(--toolbar-control-h)]",
  "min-w-[var(--toolbar-control-h)]",
  "w-10",
] as const;

describe("NavRightRail responsive geometry", () => {
  it("keeps the available sign-out action within the shared control geometry", () => {
    const { container } = render(<NavRightRail sessionLoading={false} hasUser />);

    const controls = Array.from(
      container.querySelectorAll<HTMLButtonElement>("button[data-testid]"),
    );

    expect(controls.map((control) => control.dataset.testid)).toEqual(["nav-logout"]);
    expect(screen.getByRole("button", { name: "Sign out" })).toHaveAttribute(
      "aria-label",
      "Sign out",
    );

    for (const control of controls) {
      expect(control).toHaveClass(...RESPONSIVE_GEOMETRY);
    }
  });

  it("reserves the menu button below xl and the sign-out action above it while loading", () => {
    const { container } = render(<NavRightRail sessionLoading hasUser={false} />);

    const placeholders = Array.from(
      container.querySelectorAll<HTMLElement>('[aria-hidden="true"]'),
    );

    expect(placeholders).toHaveLength(2);
    expect(placeholders[0]).toHaveClass("h-[var(--toolbar-control-h)]", "w-10");
    expect(placeholders[0]?.parentElement).toHaveClass("hidden", "xl:flex");
    expect(placeholders[1]).toHaveClass("size-11", "xl:hidden");
  });
});
