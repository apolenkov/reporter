"use client";

import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@weeklyreport/ui/components/ui/sheet/tooltip";
import {
  cloneElement,
  type ComponentProps,
  type FocusEvent,
  type JSX,
  type MouseEvent,
  type ReactElement,
  type Ref,
  type SyntheticEvent,
  useCallback,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

const DESCRIBED_BY = "aria-describedby";

interface ReasonTooltipProps {
  readonly reason: string | undefined;
  /** What hover and focus show while nothing blocks the control. */
  readonly hint?: string | undefined;
  readonly children: ReactElement<{
    [DESCRIBED_BY]?: string | undefined;
    onClickCapture?: (event: MouseEvent) => void;
  }>;
}

interface HintTooltipChildProps {
  tabIndex?: number | undefined;
  [DESCRIBED_BY]?: string | undefined;
  onClickCapture?: (event: MouseEvent) => void;
  ref?: Ref<HTMLElement> | undefined;
}

interface HintTooltipProps {
  readonly content: string;
  /** Whether the closed state explains the trigger through aria-describedby. */
  readonly describedBy?: boolean | undefined;
  /** Only make the hint focusable and visible while the trigger is clipped. */
  readonly onlyWhenClipped?: boolean | undefined;
  /** Opens on click/tap while keeping any action the trigger performs. */
  readonly openOnClick?: boolean | undefined;
  /** Where the hint opens; a neighbour on the default side stays uncovered. */
  readonly side?: ComponentProps<typeof TooltipContent>["side"];
  readonly children: ReactElement<HintTooltipChildProps>;
}

function assignRef(ref: Ref<HTMLElement> | undefined, node: HTMLElement | null): void {
  if (typeof ref === "function") ref(node);
  else if (ref) Object.assign(ref, { current: node });
}

function keepKeyboardFocusOpen(event: FocusEvent<HTMLElement>): void {
  const trigger = event.currentTarget;
  if (Object.hasOwn(trigger.dataset, "restoringFocus") || !trigger.matches(":focus-visible")) {
    event.preventDefault();
  }
}

// Radix closes every other open tooltip before it asks to open this one, so a
// hint with nothing to say has to stop the event, not only stay closed.
function keepClosed(event: SyntheticEvent): void {
  event.preventDefault();
}

// Measures whether the trigger overflows either axis and remeasures when its
// box changes or the children re-render with new text.
function useClippingTrigger(revision: unknown): {
  readonly attach: (node: HTMLElement | null) => void;
  readonly clipped: boolean;
} {
  const [node, setNode] = useState<HTMLElement | null>(null);
  const [clipped, setClipped] = useState(false);
  useLayoutEffect(() => {
    if (!node) return;
    const measure = () => {
      setClipped(node.scrollWidth > node.clientWidth || node.scrollHeight > node.clientHeight);
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => {
      observer.disconnect();
    };
  }, [node, revision]);
  return { attach: setNode, clipped };
}

// Closes with its content, so a hint never waits open and pops up by itself later.
function useOpenWhile(hasContent: boolean): readonly [boolean, (open: boolean) => void] {
  const [open, setOpen] = useState(false);
  if (open && !hasContent) setOpen(false);
  return [open, setOpen];
}

interface DescribedByState {
  readonly describedBy: boolean;
  readonly open: boolean;
  readonly hintId: string;
  readonly childDescribedBy: string | undefined;
}

function describedByValue({
  describedBy,
  open,
  hintId,
  childDescribedBy,
}: DescribedByState): string | undefined {
  if (!describedBy) return childDescribedBy;
  return open ? undefined : hintId;
}

interface TriggerState extends DescribedByState {
  readonly tabIndex: number | undefined;
  readonly showHint: boolean;
  readonly openOnClick: boolean;
  readonly setOpen: (open: boolean) => void;
}

function triggerProps(state: TriggerState): HintTooltipChildProps {
  if (!state.showHint) return {};
  const openFromClick = (event: MouseEvent) => {
    // Keep the tooltip open through the close Radix requests from this click;
    // activation-sensitive triggers opt out instead so their own handler runs.
    event.preventDefault();
    state.setOpen(true);
  };
  return {
    tabIndex: state.tabIndex ?? 0,
    [DESCRIBED_BY]: describedByValue(state),
    ...(state.openOnClick ? { onClickCapture: openFromClick } : {}),
  };
}

function useHint({ content, onlyWhenClipped = false, children }: HintTooltipProps) {
  const hintId = useId();
  const { attach, clipped } = useClippingTrigger(children);
  const mergeRef = useCallback(
    (node: HTMLElement | null) => {
      attach(node);
      assignRef(children.props.ref, node);
    },
    [attach, children],
  );
  const hasContent = content.length > 0;
  const showHint = hasContent && (!onlyWhenClipped || clipped);
  const [open, setOpen] = useOpenWhile(showHint);
  return { hintId, mergeRef, showHint, open, setOpen };
}

interface HintState {
  readonly showHint: boolean;
  readonly open: boolean;
  readonly setOpen: (open: boolean) => void;
}

interface HintLayerProps {
  readonly content: string;
  readonly side: HintTooltipProps["side"];
  readonly hint: HintState;
  readonly children: ReactElement;
}

// Keep hints inside the page landmark, but never move a dialog hint behind its overlay.
function hintLandmark(trigger: HTMLElement | null): HTMLElement | null {
  const region = trigger?.closest<HTMLElement>(
    'main, dialog, [role="dialog"], [role="alertdialog"]',
  );
  return region?.tagName === "MAIN" ? region : null;
}

function HintLayer({ content, side = "top", hint, children }: HintLayerProps) {
  const { showHint, open, setOpen } = hint;
  const trigger = useRef<HTMLButtonElement>(null);
  const [region, setRegion] = useState<HTMLElement | null>(null);
  return (
    <TooltipProvider delayDuration={0}>
      <Tooltip
        open={open}
        onOpenChange={(nextOpen) => {
          if (nextOpen && !showHint) return;
          if (nextOpen) setRegion(hintLandmark(trigger.current));
          setOpen(nextOpen);
        }}
      >
        <TooltipTrigger
          asChild
          ref={trigger}
          onFocus={showHint ? keepKeyboardFocusOpen : keepClosed}
          onPointerMove={showHint ? undefined : keepClosed}
        >
          {children}
        </TooltipTrigger>
        <TooltipContent portalContainer={region} side={side}>
          {content}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

// Non-interactive hover hint: a focusable trigger opens it on hover, keyboard
// focus and tap (controlled open, because Radix ignores touch). Pointer focus,
// such as focus returned after a touch closes a sheet, keeps the hint closed.
// The sr-only copy keeps the hint as the trigger's description while the
// tooltip is closed. `openOnClick` can be turned off for triggers that open
// their own layer, so their click handler still receives the event.
export function HintTooltip(props: HintTooltipProps): JSX.Element {
  const { content, describedBy = false, onlyWhenClipped = false, children } = props;
  const { hintId, mergeRef, ...hint } = useHint(props);
  const { showHint, open, setOpen } = hint;
  const trigger = triggerProps({
    tabIndex: children.props.tabIndex,
    childDescribedBy: children.props[DESCRIBED_BY],
    showHint,
    describedBy,
    open,
    hintId,
    openOnClick: props.openOnClick ?? true,
    setOpen,
  });
  return (
    <>
      <HintLayer content={content} side={props.side} hint={hint}>
        {cloneElement(children, { ...trigger, ...(onlyWhenClipped ? { ref: mergeRef } : {}) })}
      </HintLayer>
      {describedBy && showHint ? (
        <span id={hintId} className="sr-only">
          {content}
        </span>
      ) : null}
    </>
  );
}

// Explains why an aria-disabled control is blocked. The reason opens on hover
// and focus, and on click/tap (controlled open, because Radix ignores touch);
// preventDefault keeps Radix's own click handler from closing it again, and the
// capture phase runs even though a blocked Button drops its click handler. The
// sr-only copy supplies the description while closed; the open tooltip supplies
// its own description so assistive tech receives the reason once. Callers supply
// the TooltipProvider.
export function ReasonTooltip({ reason, hint, children }: ReasonTooltipProps): JSX.Element {
  const reasonId = useId();
  const content = reason ?? hint;
  const [open, setOpen] = useOpenWhile(Boolean(content));
  return (
    <>
      <Tooltip open={open} onOpenChange={setOpen}>
        <TooltipTrigger asChild>
          {cloneElement(children, {
            ...(reason
              ? {
                  "aria-describedby": open ? undefined : reasonId,
                  onClickCapture: (event) => {
                    event.preventDefault();
                    setOpen(true);
                  },
                }
              : {}),
          })}
        </TooltipTrigger>
        <TooltipContent>{content}</TooltipContent>
      </Tooltip>
      {reason ? (
        <span id={reasonId} className="sr-only">
          {reason}
        </span>
      ) : null}
    </>
  );
}
