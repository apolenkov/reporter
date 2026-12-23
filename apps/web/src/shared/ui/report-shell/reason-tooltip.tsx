"use client";

import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@weeklyreport/ui/components/ui/sheet/tooltip";
import {
  cloneElement,
  type JSX,
  type MouseEvent,
  type ReactElement,
  type Ref,
  useCallback,
  useId,
  useLayoutEffect,
  useState,
} from "react";

interface ReasonTooltipProps {
  readonly reason: string | undefined;
  /** What hover and focus show while nothing blocks the control. */
  readonly hint?: string | undefined;
  readonly children: ReactElement<{
    "aria-describedby"?: string | undefined;
    onClickCapture?: (event: MouseEvent) => void;
  }>;
}

interface HintTooltipChildProps {
  tabIndex?: number | undefined;
  "aria-describedby"?: string | undefined;
  onClickCapture?: (event: MouseEvent) => void;
  ref?: Ref<HTMLElement> | undefined;
}

interface HintTooltipProps {
  readonly content: string;
  /** Whether the closed state explains the trigger through aria-describedby. */
  readonly describedBy?: boolean | undefined;
  /** Only make the hint focusable and visible while the trigger is clipped. */
  readonly onlyWhenClipped?: boolean | undefined;
  readonly children: ReactElement<HintTooltipChildProps>;
}

function assignRef(ref: Ref<HTMLElement> | undefined, node: HTMLElement | null): void {
  if (typeof ref === "function") ref(node);
  else if (ref) ref.current = node;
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
    return () => observer.disconnect();
  }, [node, revision]);
  return { attach: setNode, clipped };
}

// Closes with its content, so a hint never waits open and pops up by itself later.
function useOpenWhile(hasContent: boolean): readonly [boolean, (open: boolean) => void] {
  const [open, setOpen] = useState(false);
  if (open && !hasContent) setOpen(false);
  return [open, setOpen];
}

// Non-interactive hover hint: a focusable trigger opens it on hover, keyboard
// focus and tap (controlled open, because Radix ignores touch). The sr-only
// copy keeps the hint as the trigger's description while the tooltip is closed.
export function HintTooltip({
  content,
  describedBy = false,
  onlyWhenClipped = false,
  children,
}: HintTooltipProps): JSX.Element {
  const hintId = useId();
  const { attach, clipped } = useClippingTrigger(children);
  const childRef = children.props.ref;
  const mergeRef = useCallback(
    (node: HTMLElement | null) => {
      attach(node);
      assignRef(childRef, node);
    },
    [attach, childRef],
  );
  const showHint = !onlyWhenClipped || clipped;
  const [open, setOpen] = useOpenWhile(showHint);
  return (
    <>
      <TooltipProvider delayDuration={0}>
        <Tooltip open={open} onOpenChange={setOpen}>
          <TooltipTrigger asChild>
            {cloneElement(children, {
              ...(onlyWhenClipped ? { ref: mergeRef } : {}),
              ...(showHint
                ? {
                    tabIndex: children.props.tabIndex ?? 0,
                    ...(describedBy
                      ? { "aria-describedby": open ? undefined : hintId }
                      : { "aria-describedby": children.props["aria-describedby"] }),
                    onClickCapture: (event: MouseEvent) => {
                      event.preventDefault();
                      setOpen(true);
                    },
                  }
                : {}),
            })}
          </TooltipTrigger>
          <TooltipContent>{content}</TooltipContent>
        </Tooltip>
      </TooltipProvider>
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
