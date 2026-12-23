// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";

import { fireEvent, render, screen } from "@testing-library/react";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@weeklyreport/ui/components/ui/sheet/tooltip";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

// Keep session state inert and stub navigation so the provider contract is
// exercised without unrelated application behavior.
vi.mock("../../shared/lib/auth/session-provider", () => ({
  SessionProvider: ({ children }: { readonly children: ReactNode }) => children,
  SessionContext: undefined,
  useSession: () => ({
    user: null,
    organization: null,
    isLoading: false,
  }),
}));
vi.mock("../../features/report-pages/ui/lead-report-assistant-store", () => ({
  LeadReportAssistantStore: ({ children }: { readonly children: ReactNode }) => children,
}));
vi.mock("next/navigation", () => ({
  usePathname: () => "/reporter/report",
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("../../shared/ui/navigation/nav-links/lead-report-nav-bar", () => ({
  LeadReportNavBar: () => <header data-testid="nav-bar" />,
}));
vi.mock("../../shared/ui/auth-runtime/session-end-notice", () => ({
  SessionEndNotice: () => <div data-testid="session-end-notice" />,
}));
vi.mock("../../shared/hooks/browser/use-hydrated-client", () => ({
  useHydratedClient: () => true,
}));

import { QueryWrapper } from "../../test-utils/query-wrapper";
import AppGroupLayout from "./layout";

function TooltipProbe() {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button type="button">probe</button>
      </TooltipTrigger>
      <TooltipContent>probe tooltip</TooltipContent>
    </Tooltip>
  );
}

async function renderLayout(children: ReactNode) {
  return render(await AppGroupLayout({ children }), { wrapper: QueryWrapper });
}

describe("AppGroupLayout tooltip provider", () => {
  it("mounts the SdlcTooltipProvider so tooltips actually render", async () => {
    await renderLayout(<TooltipProbe />);

    const probe = screen.getByRole("button", { name: "probe" });
    fireEvent.pointerMove(probe, { pointerType: "mouse" });

    expect(await screen.findByRole("tooltip", { name: "probe tooltip" })).toBeInTheDocument();
  });

  it("places application content inside the shared paper surface", async () => {
    await renderLayout(
      <main id="main-content" tabIndex={-1}>
        Application content
      </main>,
    );

    expect(screen.getByRole("main").closest(".operational-paper-shell")).not.toBeNull();
  });

  it("keeps the session on every protected page", async () => {
    await renderLayout(<main id="main-content" tabIndex={-1} />);

    expect(screen.getByTestId("session-end-notice")).toBeInTheDocument();
  });

  it("holds the nav bar and the page in one viewport column", async () => {
    await renderLayout(
      <main id="main-content" tabIndex={-1}>
        Application content
      </main>,
    );

    const column = screen.getByRole("main").closest(".app-viewport");
    expect(column).not.toBeNull();
    expect(column).toContainElement(screen.getByTestId("nav-bar"));
    expect(column).toContainElement(screen.getByRole("main"));
  });
});
