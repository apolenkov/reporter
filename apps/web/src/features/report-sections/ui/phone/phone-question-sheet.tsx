"use client";

import { Sheet, SheetContent, SheetTitle } from "@weeklyreport/ui/components/ui/sheet/sheet";
import type { JSX, ReactNode } from "react";

interface PhoneQuestionSheetProps {
  readonly title: string;
  readonly children: ReactNode;
}

function keepOpen(event: Event): void {
  event.preventDefault();
}

/**
 * A short question about one record, over the page. The question owns its Save
 * and Cancel, so a stray press beside it cannot drop a typed reason.
 */
export function PhoneQuestionSheet({ title, children }: PhoneQuestionSheetProps): JSX.Element {
  return (
    <Sheet open>
      <SheetContent
        side="bottom"
        showCloseButton={false}
        aria-describedby={undefined}
        onInteractOutside={keepOpen}
        onEscapeKeyDown={keepOpen}
        onOpenAutoFocus={keepOpen}
        onCloseAutoFocus={keepOpen}
        className="rounded-t-lg p-4"
      >
        <SheetTitle className="text-base wrap-anywhere">{title}</SheetTitle>
        {children}
      </SheetContent>
    </Sheet>
  );
}
