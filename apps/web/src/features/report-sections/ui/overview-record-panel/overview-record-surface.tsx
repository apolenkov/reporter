import { Dialog, DialogContent, DialogTitle } from "@weeklyreport/ui/components/ui/dialog";
import { PopoverContent } from "@weeklyreport/ui/components/ui/popover";
import { Sheet, SheetContent, SheetTitle } from "@weeklyreport/ui/components/ui/sheet/sheet";
import { isOnNotice } from "@weeklyreport/ui/lib/notice";
import { type JSX, type ReactNode, type RefObject, useSyncExternalStore } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { ConfirmDeleteDialog } from "../../../../shared/ui/dialogs/confirm-delete-dialog";
import { ConfirmationDialog } from "../../../../shared/ui/dialogs/confirmation-dialog";
import { cssLengthToPx } from "../css-length";
import type { PanelProps } from "../overview-record-context/overview-record-context";
const query = "(max-width: 760px), (pointer: coarse)";
const COLLISION_GAP_PX = 8;
function subscribe(change: () => void) {
  if (typeof window.matchMedia !== "function") return () => undefined;
  const media = window.matchMedia(query);
  media.addEventListener("change", change);
  return () => {
    media.removeEventListener("change", change);
  };
}
function subscribeStickyOffset(change: () => void) {
  const observer = new MutationObserver(change);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["style"],
  });
  window.addEventListener("resize", change);
  return () => {
    observer.disconnect();
    window.removeEventListener("resize", change);
  };
}
function getStickyOffset() {
  const root = getComputedStyle(document.documentElement);
  const offset = cssLengthToPx(
    root.getPropertyValue("--sticky-toolbar-offset"),
    Number.parseFloat(root.fontSize),
  );
  // An unset or zero offset still keeps the popover off the viewport edge.
  return offset !== null && offset > 0 ? offset : COLLISION_GAP_PX;
}
function useStickyToolbarOffset() {
  return useSyncExternalStore(subscribeStickyOffset, getStickyOffset, () => COLLISION_GAP_PX);
}
interface SurfaceHandlers {
  readonly outside: (event: Event) => void;
  readonly escape: (event: KeyboardEvent) => void;
}

function createSurfaceHandlers({
  dirty,
  nested,
  close,
  cancel,
}: {
  readonly dirty: boolean;
  readonly nested: boolean;
  readonly close: () => void;
  readonly cancel: () => void;
}): SurfaceHandlers {
  return {
    outside: (event: Event) => {
      event.preventDefault();
      if (!dirty && !nested && !isOnNotice(event)) close();
    },
    escape: (event: KeyboardEvent) => {
      event.preventDefault();
      if (!nested && !event.isComposing) cancel();
    },
  };
}
function focusFirstRecordField(event: Event) {
  event.preventDefault();
  const node = event.target;
  if (node instanceof HTMLElement)
    (node.querySelector("textarea") ?? node.querySelector("button"))?.focus();
}
function preventRestoreFocus(event: Event) {
  event.preventDefault();
}
const layerProps = ({ outside, escape }: SurfaceHandlers) => ({
  onInteractOutside: outside,
  onEscapeKeyDown: escape,
  onCloseAutoFocus: preventRestoreFocus,
  onOpenAutoFocus: focusFirstRecordField,
});
type ModalSurfaceProps = SurfaceHandlers & { readonly children: ReactNode };
function SheetSurface({ children, ...handlers }: ModalSurfaceProps) {
  const t = useTranslations("leadOverview");
  return (
    <Sheet open>
      <SheetContent
        side="bottom"
        aria-describedby={undefined}
        {...layerProps(handlers)}
        showCloseButton={false}
        className="bg-popover p-4 [&_button]:min-h-11 [&_button]:min-w-11"
      >
        <SheetTitle className="sr-only">{t("rec.r")}</SheetTitle>
        {children}
      </SheetContent>
    </Sheet>
  );
}

/** Every field at once needs the middle of the screen, not the space beside a line. */
function DialogSurface({ children, ...handlers }: ModalSurfaceProps) {
  const t = useTranslations("leadOverview");
  return (
    <Dialog open>
      <DialogContent
        size="lg"
        aria-describedby={undefined}
        {...layerProps(handlers)}
        showCloseButton={false}
        className="block overflow-y-auto overscroll-contain p-4 sm:max-w-3xl"
      >
        <DialogTitle className="sr-only">{t("rec.r")}</DialogTitle>
        {children}
      </DialogContent>
    </Dialog>
  );
}

type PopoverSurfaceProps = SurfaceHandlers & {
  readonly children: ReactNode;
  readonly stickyOffset: number;
  readonly nested: boolean;
  readonly trigger: RefObject<HTMLButtonElement | null>;
};

function PopoverSurface(props: PopoverSurfaceProps) {
  const { children, outside, escape, stickyOffset, nested, trigger } = props;
  const t = useTranslations("leadOverview");
  return (
    <PopoverContent
      aria-label={t("rec.r")}
      className="w-98 overflow-y-auto overscroll-contain"
      style={{
        maxHeight:
          "min(var(--radix-popover-content-available-height, calc(100dvh - 1rem)), calc(100dvh - var(--sticky-toolbar-offset, 0px) - 1rem))",
      }}
      collisionPadding={{
        top: stickyOffset,
        right: COLLISION_GAP_PX,
        bottom: COLLISION_GAP_PX,
        left: COLLISION_GAP_PX,
      }}
      {...layerProps({ outside, escape })}
      onKeyDown={(event) => {
        leaveOnTab(event, { nested, trigger });
      }}
    >
      {children}
    </PopoverContent>
  );
}

function useIsSheet(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => typeof window.matchMedia === "function" && window.matchMedia(query).matches,
    () => false,
  );
}

export function OverviewRecordSurface({
  children,
  trigger,
  dirty,
  nested,
  wide = false,
  close,
  cancel,
}: {
  readonly children: ReactNode;
  readonly trigger: RefObject<HTMLButtonElement | null>;
  readonly dirty: boolean;
  readonly nested: boolean;
  /** The full form of a record instead of a single field. */
  readonly wide?: boolean;
  readonly close: () => void;
  readonly cancel: () => void;
}): JSX.Element {
  const sheet = useIsSheet();
  const stickyOffset = useStickyToolbarOffset();
  const handlers = createSurfaceHandlers({ dirty, nested, close, cancel });
  if (sheet) return <SheetSurface {...handlers}>{children}</SheetSurface>;
  if (wide) return <DialogSurface {...handlers}>{children}</DialogSurface>;
  return (
    <PopoverSurface {...handlers} {...{ stickyOffset, nested, trigger }}>
      {children}
    </PopoverSurface>
  );
}

// Which edge of the panel a Tab press is about to step over.
function tabDirection(event: React.KeyboardEvent<HTMLDivElement>): "back" | "forward" | null {
  const buttons = event.currentTarget.querySelectorAll<HTMLElement>(
    "textarea:not(:disabled),button:not(:disabled),input:not(:disabled)",
  );
  if (event.shiftKey) return buttons[0]?.isSameNode(event.target as Node) ? "back" : null;
  return buttons[buttons.length - 1]?.isSameNode(event.target as Node) ? "forward" : null;
}

// The next focusable element of the page after the panel's trigger.
function elementAfter(anchor: HTMLElement): HTMLElement | undefined {
  const candidates = [
    ...document.querySelectorAll<HTMLElement>(
      'a[href],button:not(:disabled),input:not(:disabled),textarea:not(:disabled),[tabindex="0"]',
    ),
  ].filter(
    (node) =>
      !node.closest(
        "[hidden],[inert],[data-radix-focus-guard],[data-radix-popper-content-wrapper]",
      ) && node.getClientRects().length > 0,
  );
  return candidates[candidates.indexOf(anchor) + 1];
}

function leaveOnTab(
  event: React.KeyboardEvent<HTMLDivElement>,
  {
    nested,
    trigger,
  }: {
    nested: boolean;
    trigger: RefObject<HTMLButtonElement | null>;
  },
) {
  if (event.key !== "Tab" || nested) return;
  const direction = tabDirection(event);
  if (!direction) return;
  event.preventDefault();
  const anchor = trigger.current;
  if (!anchor) return;
  (direction === "back" ? anchor : (elementAfter(anchor) ?? anchor)).focus();
}

export type PanelConfirmKind = "discard" | "delete" | null;

type PanelConfirmProps = Pick<PanelProps, "item" | "editor"> & {
  readonly confirm: PanelConfirmKind;
  readonly setConfirm: (value: null) => void;
  readonly step: boolean;
  readonly field: RefObject<HTMLTextAreaElement | null>;
};

function DeleteConfirm({
  confirm,
  item,
  editor,
  step,
  close,
}: Pick<PanelConfirmProps, "confirm" | "item" | "editor" | "step"> & {
  readonly close: () => void;
}) {
  const t = useTranslations("leadOverview");
  return (
    <ConfirmDeleteDialog
      open={confirm === "delete"}
      title={step ? t("rec.dn") : t("rec.de")}
      preview={item.text}
      onConfirm={() => {
        editor.remove?.(step);
        close();
      }}
      onCancel={close}
    />
  );
}

function DiscardConfirm({
  confirm,
  editor,
  field,
  close,
}: Pick<PanelConfirmProps, "confirm" | "editor" | "field"> & { readonly close: () => void }) {
  const t = useTranslations("leadOverview");
  const tRecords = useTranslations("leadRecords");
  return (
    <ConfirmationDialog
      open={confirm === "discard"}
      title={t("rec.dt")}
      description={tRecords("shared.dialogs.discardDescription")}
      confirmLabel={t("sh.ds")}
      cancelLabel={t("sh.ke")}
      variant="destructive"
      restoreFocusRef={field}
      onConfirm={() => {
        (editor.discard ?? editor.close)();
        close();
      }}
      onClose={close}
    />
  );
}

export function PanelConfirm(props: PanelConfirmProps): JSX.Element {
  const { setConfirm } = props;
  const close = () => {
    setConfirm(null);
  };
  return (
    <>
      <DeleteConfirm {...props} close={close} />
      <DiscardConfirm {...props} close={close} />
    </>
  );
}
