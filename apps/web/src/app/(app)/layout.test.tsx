// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";

import { fireEvent, render, screen } from "@testing-library/react";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@weeklyreport/ui/components/ui/sheet/tooltip";
import { describe, expect, it, vi } from "vitest";

// Keep session state inert and stub navigation so the provider contract is
// exercised without unrelated application behavior.
vi.mock("../../shared/lib/auth/session-provider", () => ({
  SessionProvider: ({ children }: { readonly children: React.ReactNode }) => children,
  SessionContext: undefined,
  useSession: () => ({
    user: null,
    organization: null,
    isLoading: false,
  }),
}));
vi.mock("../../features/report-pages/ui/lead-report-assistant-store", () => ({
  LeadReportAssistantStore: ({ children }: { readonly children: React.ReactNode }) => children,
}));
vi.mock("next/navigation", () => ({
  usePathname: () => "/reporter/report",
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("../../shared/ui/navigation/nav-links/lead-report-nav-bar", () => ({
  LeadReportNavBar: () => <header data-testid="nav-bar" />,
}));
vi.mock("../../shared/hooks/browser/use-hydrated-client", () => ({
  useHydratedClient: () => true,
}));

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

describe("AppGroupLayout tooltip provider", () => {
  it("mounts the SdlcTooltipProvider so tooltips actually render", async () => {
    render(
      <AppGroupLayout>
        <TooltipProbe />
      </AppGroupLayout>,
    );

    const probe = screen.getByRole("button", { name: "probe" });
    fireEvent.pointerMove(probe, { pointerType: "mouse" });

    expect(await screen.findByRole("tooltip", { name: "probe tooltip" })).toBeInTheDocument();
  });

  it("places application content inside the shared paper surface", () => {
    render(
      <AppGroupLayout>
        <main id="main-content" tabIndex={-1}>
          Application content
        </main>
      </AppGroupLayout>,
    );

    expect(screen.getByRole("main").closest(".operational-paper-shell")).not.toBeNull();
  });

  it("holds the nav bar and the page in one viewport column", () => {
    render(
      <AppGroupLayout>
        <main id="main-content" tabIndex={-1}>
          Application content
        </main>
      </AppGroupLayout>,
    );

    const column = screen.getByRole("main").closest(".app-viewport");
    expect(column).not.toBeNull();
    expect(column).toContainElement(screen.getByTestId("nav-bar"));
    expect(column).toContainElement(screen.getByRole("main"));
  });
});
