import { Dialog, DialogContent, DialogTitle } from "@weeklyreport/ui/components/ui/dialog";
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
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) requestClose();
      }}
    >
      <DialogContent
        ref={panel}
        aria-modal="true"
        aria-describedby={undefined}
        className="max-h-[calc(100dvh-2rem)] gap-4 overflow-y-auto overscroll-contain p-4 sm:max-w-3xl max-sm:max-w-full max-sm:max-h-dvh"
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
        <DialogTitle className="min-w-0 pr-10 text-base wrap-anywhere">{props.title}</DialogTitle>
        {props.children}
      </DialogContent>
    </Dialog>
  );
}
