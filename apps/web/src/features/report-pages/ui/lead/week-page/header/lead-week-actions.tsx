"use client";

import Link from "next/link";
import { createContext, type JSX, type ReactNode, useContext, useEffect, useState } from "react";
import { createPortal } from "react-dom";

import { useTranslations } from "../../../../../../i18n/provider";

const PhoneActionsTarget = createContext<HTMLDivElement | null>(null);

// Keep one set of actions. Only the pinned bar belongs after the step in tab order.
export function WeekActionScope({ children }: { readonly children: ReactNode }): JSX.Element {
  const [target, setTarget] = useState<HTMLDivElement | null>(null);
  const [pinned, setPinned] = useState(false);
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const media = window.matchMedia("screen and (width < 48rem) and (height >= 32rem)");
    const update = () => {
      setPinned(media.matches);
    };
    update();
    media.addEventListener("change", update);
    return () => {
      media.removeEventListener("change", update);
    };
  }, []);
  return (
    <PhoneActionsTarget.Provider value={pinned ? target : null}>
      {children}
      {pinned ? <div className="contents" ref={setTarget} /> : null}
    </PhoneActionsTarget.Provider>
  );
}

/** On a phone the bar follows the step in the DOM and stays at the bottom of the screen. */
export function PinnedWeekActions({ children }: { readonly children: ReactNode }): ReactNode {
  const target = useContext(PhoneActionsTarget);
  return target ? createPortal(children, target) : children;
}

export interface LeadWeekActionsProps {
  readonly saveStatusShort: string | undefined; // aria-hidden, phones only
  /** Absent where the slides link belongs to the tabs line instead. */
  readonly slidesHref?: string | undefined;
  readonly more: ReactNode;
  readonly primary: ReactNode;
}

// The state line above says it in full, so large text drops this copy.
function PhoneSaveStatus({ text }: { readonly text: string }) {
  return (
    <div className="@container mr-auto min-w-0 flex-1 md:hidden">
      <span
        aria-hidden="true"
        className="block truncate text-sm text-[var(--color-muted-foreground)] @max-[5rem]:hidden"
      >
        {text}
      </span>
    </div>
  );
}

function SlidesActionLink({ href }: { readonly href: string }): JSX.Element {
  const t = useTranslations("leadHeader");
  return (
    <Link
      href={href}
      scroll={false}
      className="hidden min-h-[var(--touch-target-min)] items-center rounded-[var(--radius)] px-3 text-sm font-medium text-[var(--color-foreground)] hover:bg-[var(--color-surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)] md:inline-flex"
    >
      {t("toolbar.slides")}
    </Link>
  );
}

function useActionTarget(primary: ReactNode, saveStatusShort: string | undefined) {
  const target = useContext(PhoneActionsTarget);
  // A lone menu stays beside the title even on a phone.
  const menuOnly = primary === null && saveStatusShort === undefined;
  return { menuOnly, target: menuOnly ? null : target };
}

// One group in the DOM: beside the title on a wide screen, pinned to the bottom
// of a phone by the page styles. The positioned root also anchors the menu.
export function LeadWeekActions({
  saveStatusShort,
  slidesHref,
  more,
  primary,
}: LeadWeekActionsProps): JSX.Element {
  const tc = useTranslations("common");
  const { menuOnly, target } = useActionTarget(primary, saveStatusShort);
  const actions = (
    <div
      className={`lead-week-actions flex min-w-0 items-center justify-end gap-2 max-md:relative ${
        menuOnly ? "max-md:ml-auto max-md:shrink-0" : "max-md:w-full"
      } md:ml-auto md:shrink-0`}
      data-print-hide="true"
      data-menu-only={menuOnly ? "true" : undefined}
      data-testid="lead-week-actions"
      role="group"
      aria-label={tc("toolbar.documentActions")}
    >
      {saveStatusShort ? <PhoneSaveStatus text={saveStatusShort} /> : null}
      {slidesHref === undefined ? null : <SlidesActionLink href={slidesHref} />}
      <div className="shrink-0">{more}</div>
      <div className="flex min-w-0 justify-end">{primary}</div>
    </div>
  );
  return target ? createPortal(actions, target) : actions;
}
