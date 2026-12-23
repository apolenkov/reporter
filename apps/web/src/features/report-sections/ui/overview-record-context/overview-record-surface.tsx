import { PopoverContent } from "@weeklyreport/ui/components/ui/popover";
import { Sheet, SheetContent, SheetTitle } from "@weeklyreport/ui/components/ui/sheet/sheet";
import { isOnNotice } from "@weeklyreport/ui/lib/notice";
import { type JSX, type ReactNode, type RefObject, useSyncExternalStore } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { ConfirmDeleteDialog } from "../../../../shared/ui/dialogs/confirm-delete-dialog";
import { ConfirmationDialog } from "../../../../shared/ui/dialogs/confirmation-dialog";
import { cssLengthToPx } from "../css-length";
import type { PanelProps } from "./overview-record-context";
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
function createSurfaceHandlers(
  dirty: boolean,
  nested: boolean,
  close: () => void,
  cancel: () => void,
) {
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
export function OverviewRecordSurface({
  children,
  trigger,
  dirty,
  nested,
  close,
  cancel,
}: {
  readonly children: ReactNode;
  readonly trigger: RefObject<HTMLButtonElement | null>;
  readonly dirty: boolean;
  readonly nested: boolean;
  readonly close: () => void;
  readonly cancel: () => void;
}): JSX.Element {
  const t = useTranslations("leadOverview");
  const sheet = useSyncExternalStore(
    subscribe,
    () => typeof window.matchMedia === "function" && window.matchMedia(query).matches,
    () => false,
  );
  const stickyOffset = useStickyToolbarOffset();
  const { outside, escape } = createSurfaceHandlers(dirty, nested, close, cancel);
  if (sheet)
    return (
      <Sheet open>
        <SheetContent
          side="bottom"
          aria-describedby={undefined}
          onEscapeKeyDown={escape}
          onInteractOutside={outside}
          onCloseAutoFocus={preventRestoreFocus}
          onOpenAutoFocus={focusFirstRecordField}
          showCloseButton={false}
          className="p-4 [&_button]:min-h-11 [&_button]:min-w-11"
        >
          <SheetTitle className="sr-only">{t("rec.r")}</SheetTitle>
          {children}
        </SheetContent>
      </Sheet>
    );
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
      onInteractOutside={outside}
      onEscapeKeyDown={escape}
      onCloseAutoFocus={preventRestoreFocus}
      onOpenAutoFocus={focusFirstRecordField}
      onKeyDown={(event) => {
        leaveOnTab(event, { nested, trigger });
      }}
    >
      {children}
    </PopoverContent>
  );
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
  const buttons = event.currentTarget.querySelectorAll<HTMLElement>(
    "textarea:not(:disabled),button:not(:disabled),input:not(:disabled)",
  );
  const back = event.shiftKey && buttons[0]?.isSameNode(event.target as Node);
  const forward = !event.shiftKey && buttons[buttons.length - 1]?.isSameNode(event.target as Node);
  if (!back && !forward) return;
  event.preventDefault();
  const anchor = trigger.current;
  if (!anchor) return;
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
  const next = candidates[candidates.indexOf(anchor) + 1];
  (back ? anchor : (next ?? anchor)).focus();
}

export type PanelConfirmKind = "discard" | "delete" | null;

export function PanelConfirm({
  confirm,
  setConfirm,
  item,
  editor,
  step,
  field,
}: Pick<PanelProps, "item" | "editor"> & {
  readonly confirm: PanelConfirmKind;
  readonly setConfirm: (value: null) => void;
  readonly step: boolean;
  readonly field: RefObject<HTMLTextAreaElement | null>;
}): JSX.Element {
  const t = useTranslations("leadOverview");
  const tRecords = useTranslations("leadRecords");
  const close = () => {
    setConfirm(null);
  };
  return (
    <>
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
    </>
  );
}
