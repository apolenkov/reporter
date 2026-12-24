import { Sheet, SheetContent, SheetTitle } from "@weeklyreport/ui/components/ui/sheet/sheet";
import { type JSX, type ReactNode, type RefObject, useRef } from "react";

interface OverviewItemDialogSurfaceProps {
  readonly title: string;
  readonly onCancel: () => void;
  readonly restoreFocus?: (() => void) | undefined;
  readonly requestCloseRef: RefObject<(() => void) | null>;
  readonly children: ReactNode;
}

function useGuardedClose(onCancel: () => void, requestCloseRef: RefObject<(() => void) | null>) {
  const panel = useRef<HTMLDivElement>(null);
  const requestClose = () => {
    if (requestCloseRef.current) requestCloseRef.current();
    else if (panel.current && !panel.current.querySelector("form")) onCancel();
  };
  return { panel, requestClose };
}

export function OverviewItemDialogSurface(props: OverviewItemDialogSurfaceProps): JSX.Element {
  const { panel, requestClose } = useGuardedClose(props.onCancel, props.requestCloseRef);
  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open) requestClose();
      }}
    >
      <SheetContent
        ref={panel}
        aria-modal="true"
        aria-describedby={undefined}
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto p-4 bg-[var(--color-popover)] sm:max-w-3xl max-md:[&_[data-slot=sheet-close]]:min-h-[var(--touch-target-min)] max-md:[&_[data-slot=sheet-close]]:min-w-[var(--touch-target-min)]"
        onOpenAutoFocus={(event) => {
          // The canonical editor focuses its description on mount and batch reset.
          event.preventDefault();
        }}
        onCloseAutoFocus={(event) => {
          // Overview owns trigger/new-item focus, including identity changes after save.
          event.preventDefault();
          props.restoreFocus?.();
        }}
      >
        <SheetTitle className="pr-10">{props.title}</SheetTitle>
        {props.children}
      </SheetContent>
    </Sheet>
  );
}
