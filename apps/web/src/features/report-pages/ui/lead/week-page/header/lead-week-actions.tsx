"use client";

import { useSearchParams } from "next/navigation";
import { createContext, type JSX, type ReactNode, useContext, useEffect, useState } from "react";
import { createPortal } from "react-dom";

import { useTranslations } from "../../../../../../i18n/provider";
import { feedbackSearchParams } from "../../../../../../shared/lib/navigation/canonical-lead-report-path";
import { getScalarSearchParam } from "../../../../../../shared/lib/navigation/scalar-search-param";
import { LEAD_REPORT_ROUTE } from "../../../../../../shared/ui/navigation/nav-links/nav-links";
import { LeadReportViewModeToggle } from "../../chrome/lead-form-toolbar-layout/lead-report-view-mode-toggle";

// Share the deck's immediate selection while the router catches up with replaceState.
export const WeekSlideQuery = createContext<URLSearchParams | null>(null);

export function useWeekQuery(): Pick<URLSearchParams, "getAll"> {
  const query = useSearchParams();
  return useContext(WeekSlideQuery) ?? query;
}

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
  readonly reportId: string | null;
  readonly slidesMode: boolean;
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

type WeekViewModeProps = Pick<LeadWeekActionsProps, "reportId" | "slidesMode"> & {
  readonly labels?: "desktop" | "always";
};

export function WeekViewMode({
  reportId,
  slidesMode,
  labels = "desktop",
}: WeekViewModeProps): JSX.Element {
  const query = useWeekQuery();
  const base = reportId
    ? `${LEAD_REPORT_ROUTE}/${encodeURIComponent(reportId)}`
    : LEAD_REPORT_ROUTE;
  const context = feedbackSearchParams(query);
  ["step", "slide", "archive", "scope"].forEach((key) => {
    const value = getScalarSearchParam(query, key);
    if (value) context.set(key, value);
  });
  const reportHref = context.size > 0 ? `${base}?${context.toString()}` : base;
  context.set("mode", "slides");
  const author = getScalarSearchParam(query, "authorId");
  if (author) context.set("authorId", author);
  return (
    <LeadReportViewModeToggle
      reportHref={reportHref}
      slidesHref={`${base}?${context.toString()}`}
      slidesMode={slidesMode}
      labels={labels}
    />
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
  reportId,
  slidesMode,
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
      <WeekViewMode reportId={reportId} slidesMode={slidesMode} />
      <div className="shrink-0">{more}</div>
      <div className="flex min-w-0 justify-end">{primary}</div>
    </div>
  );
  return target ? createPortal(actions, target) : actions;
}
