import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent, { PointerEventsCheckLevel } from "@testing-library/user-event";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@weeklyreport/ui/components/ui/sheet/sheet";
import { describe, expect, it, vi } from "vitest";

import { MobileNav } from "../../navigation/mobile-nav";

// SheetHeader must provide right clearance for the absolute close
// button (top-2 right-2 size-11) so long titles do not underlap the close control.
describe("a message above an open sheet", () => {
  it("can be pressed without closing the sheet", async () => {
    const user = userEvent.setup({ pointerEventsCheck: PointerEventsCheckLevel.Never });
    const [onOpenChange, onContinue] = [vi.fn(), vi.fn()];
    render(
      <>
        <Sheet open onOpenChange={onOpenChange}>
          <SheetContent aria-describedby={undefined}>
            <SheetTitle>Title</SheetTitle>
          </SheetContent>
        </Sheet>
        <div role="status" aria-live="polite" data-notice="">
          <button type="button" onClick={onContinue}>
            Continue
          </button>
        </div>
      </>,
    );

    await user.click(screen.getByRole("button", { name: "Continue" }));

    expect(onContinue).toHaveBeenCalledOnce();
    expect(onOpenChange).not.toHaveBeenCalled();
  });
});

describe("SheetHeader close clearance (C5362)", () => {
  it("provides default right clearance (pr-14) on SheetHeader", () => {
    render(
      <Sheet open>
        <SheetContent>
          <SheetHeader data-testid="header">
            <SheetTitle>Title</SheetTitle>
          </SheetHeader>
        </SheetContent>
      </Sheet>,
    );

    const header = document.querySelector('[data-slot="sheet-header"]');
    expect(header).toBeInTheDocument();
    expect(header).toHaveClass("pr-14");
  });

  it("retains right clearance in MobileNav SheetHeader when opened", async () => {
    const user = userEvent.setup();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MobileNav links={[]} role="lead" initials="TU" userName="Test User" department="" />
      </QueryClientProvider>,
    );

    await user.click(screen.getByRole("button", { name: "Open navigation menu" }));

    const header = document.querySelector('[data-slot="sheet-header"]');
    expect(header).toBeInTheDocument();
    expect(header).toHaveClass("pr-14");
    expect(header).toHaveClass("p-4");
  });
});
