import { AlertDialog } from "@weeklyreport/ui/components/ui/alert-dialog";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { PopoverContent } from "@weeklyreport/ui/components/ui/popover";
import { Sheet, SheetContent, SheetTitle } from "@weeklyreport/ui/components/ui/sheet/sheet";
import { type JSX, type ReactNode, type RefObject, useSyncExternalStore } from "react";

import { type AppTranslator, useTranslations } from "../../../../i18n/provider";
import { cssLengthToPx } from "../css-length";
import type { PanelProps } from "./overview-record-context";
const query = "(max-width: 760px), (pointer: coarse)";
const COLLISION_GAP_PX = 8;
function subscribe(change: () => void) {
  if (typeof window.matchMedia !== "function") return () => undefined;
  const media = window.matchMedia(query);
  media.addEventListener("change", change);
  return () => media.removeEventListener("change", change);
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
      if (!dirty && !nested) close();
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
      className="w-[392px] overflow-y-auto overscroll-contain"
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

function confirmTitle(
  confirm: PanelConfirmKind,
  step: boolean,
  t: AppTranslator<"leadOverview">,
): string {
  if (confirm === "delete") {
    if (step) return t("rec.dn");
    return t("rec.de");
  }
  return t("rec.dt");
}

export function PanelConfirm({
  confirm,
  setConfirm,
  item,
  editor,
  step,
  field,
  actionRow,
  returnToDelete,
}: Pick<PanelProps, "item" | "editor"> & {
  readonly returnToDelete: RefObject<boolean>;
  readonly confirm: PanelConfirmKind;
  readonly setConfirm: (value: null) => void;
  readonly step: boolean;
  readonly field: RefObject<HTMLTextAreaElement | null>;
  readonly actionRow: RefObject<HTMLDivElement | null>;
}): JSX.Element {
  const t = useTranslations("leadOverview");
  const tc = useTranslations("common");
  return (
    <AlertDialog.Root open={!!confirm}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-(--layer-overlay) bg-overlay" />
        <AlertDialog.Content
          aria-describedby={undefined}
          className="fixed top-1/2 left-1/2 z-(--layer-dialog) -translate-x-1/2 -translate-y-1/2 rounded-lg border bg-card p-4 shadow-lg"
          onEscapeKeyDown={(event) => {
            event.preventDefault();
            setConfirm(null);
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            if (returnToDelete.current) {
              const deleteLabel = tc("actions.delete");
              const buttons = actionRow.current?.querySelectorAll<HTMLElement>("button") ?? [];
              const deleteButton = [...buttons].find(
                (button) => button.getAttribute("aria-label") === deleteLabel,
              );
              deleteButton?.focus();
            } else {
              field.current?.focus();
            }
          }}
        >
          <AlertDialog.Title>{confirmTitle(confirm, step, t)}</AlertDialog.Title>
          {confirm === "delete" && <AlertDialog.Description>{item.text}</AlertDialog.Description>}
          <AlertDialog.Cancel asChild>
            <Button variant="ghost" onClick={() => setConfirm(null)}>
              {confirm === "delete" ? tc("actions.cancel") : t("sh.ke")}
            </Button>
          </AlertDialog.Cancel>
          <AlertDialog.Action asChild>
            <Button
              onClick={() => {
                if (confirm === "delete") editor.remove?.(step);
                else (editor.discard ?? editor.close)();
                setConfirm(null);
              }}
            >
              {confirm === "delete" ? tc("actions.delete") : t("sh.ds")}
            </Button>
          </AlertDialog.Action>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
