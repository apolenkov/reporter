"use client";

import { Ellipsis } from "lucide-react";
import { type JSX, type ReactNode, type RefObject, useEffect, useRef } from "react";

import { useTranslations } from "../../../../../../i18n/provider";

export interface LeadWeekMoreMenuProps {
  readonly children: ReactNode;
}

interface MenuDismiss {
  readonly rootRef: RefObject<HTMLDetailsElement | null>;
  readonly markPressedInside: () => void;
}

// Only a key from the menu's own DOM: a portaled layer closes itself first.
function useCloseOnEscape(rootRef: RefObject<HTMLDetailsElement | null>): void {
  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      const root = rootRef.current;
      if (!root?.open || event.key !== "Escape" || event.defaultPrevented) return;
      if (!(event.target instanceof Node) || !root.contains(event.target)) return;
      // The period picker keeps focus on its trigger while its list lives in a portal.
      if (root.querySelector('[role="combobox"][aria-expanded="true"]')) return;
      event.preventDefault();
      root.open = false;
      root.querySelector("summary")?.focus();
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [rootRef]);
}

// Lists and dialogs opened from the menu are portaled outside its DOM node. A
// React pointer event still bubbles from them to the menu, so the menu marks the
// press as its own before the document listener decides whether to close.
function useMenuDismiss(): MenuDismiss {
  const rootRef = useRef<HTMLDetailsElement>(null);
  const pressedInsideRef = useRef(false);
  useEffect(() => {
    const forgetPress = () => {
      pressedInsideRef.current = false;
    };
    const closeOnOutsidePress = () => {
      if (!pressedInsideRef.current && rootRef.current) rootRef.current.open = false;
    };
    document.addEventListener("pointerdown", forgetPress, true);
    document.addEventListener("pointerdown", closeOnOutsidePress);
    return () => {
      document.removeEventListener("pointerdown", forgetPress, true);
      document.removeEventListener("pointerdown", closeOnOutsidePress);
    };
  }, []);
  useCloseOnEscape(rootRef);
  return {
    rootRef,
    markPressedInside: () => {
      pressedInsideRef.current = true;
    },
  };
}

export function LeadWeekMoreMenu({ children }: LeadWeekMoreMenuProps): JSX.Element {
  const t = useTranslations("leadHeader");
  const { rootRef, markPressedInside } = useMenuDismiss();
  return (
    <details
      ref={rootRef}
      data-testid="lead-week-more"
      className="md:relative"
      onPointerDown={markPressedInside}
    >
      <summary
        aria-label={t("week.more")}
        title={t("week.more")}
        className="flex size-[var(--touch-target-min)] cursor-pointer list-none items-center justify-center rounded-[var(--radius)] text-[var(--color-foreground)] hover:bg-[var(--color-surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)] [&::-webkit-details-marker]:hidden"
      >
        <Ellipsis aria-hidden="true" className="size-5" />
      </summary>
      <div className="lead-week-more-panel absolute top-full right-0 z-[var(--layer-sticky)] mt-2 grid max-h-[60dvh] w-max max-w-[calc(100vw-2rem)] min-w-[min(16rem,calc(100vw-2rem))] grid-cols-[minmax(0,1fr)] justify-items-start gap-2 overflow-y-auto overscroll-contain rounded-md border border-[var(--color-border)] bg-[var(--color-card)] p-3 shadow-lg max-md:right-4 max-md:left-4 max-md:w-auto">
        {children}
      </div>
    </details>
  );
}
