"use client";

import {
  createContext,
  type JSX,
  type ReactNode,
  type RefCallback,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { useTranslations } from "../../../../i18n/provider";
import {
  REPORT_TOOLBAR_FRAME_BASE_CLASS,
  REPORT_TOOLBAR_FRAME_STICKY_CLASS,
  REPORT_TOOLBAR_ROW_CLASS,
} from "./report-toolbar-layout";

const REPORT_TOOLBAR_FRAME_CLASS = `${REPORT_TOOLBAR_FRAME_BASE_CLASS} bg-[var(--color-surface-hover)]/70`;

// Week tabs mount inside the report body while the toolbar sits in the header.
// A context connects the real tab element so the toolbar observes only it.
interface StickyWeekTabsRegistry {
  readonly element: HTMLElement | null;
  readonly register: (element: HTMLElement | null) => void;
}

const StickyWeekTabsContext = createContext<StickyWeekTabsRegistry>({
  element: null,
  register: () => undefined,
});

export function StickyWeekTabsProvider({
  children,
}: {
  readonly children: ReactNode;
}): JSX.Element {
  const [element, setElement] = useState<HTMLElement | null>(null);
  const register = useCallback((next: HTMLElement | null) => setElement(next), []);
  const value = useMemo(() => ({ element, register }), [element, register]);
  return <StickyWeekTabsContext.Provider value={value}>{children}</StickyWeekTabsContext.Provider>;
}

export function useStickyWeekTabsRef(): RefCallback<HTMLElement> {
  const { register } = useContext(StickyWeekTabsContext);
  return useCallback(
    (node: HTMLElement | null) => {
      register(node);
    },
    [register],
  );
}

interface ReportToolbarProps {
  // Context-control row only. Document actions render on the page header via
  // DocumentActionGroup (report-toolbar-layout).
  readonly contextControls?: ReactNode;
  // Opt-in pin to viewport top (lead context bar). Default false elsewhere.
  readonly sticky?: boolean;
  readonly layoutKey?: string;
}

const SCROLL_OFFSET_VAR = "--sticky-toolbar-offset";
const TOOLBAR_HEIGHT_VAR = "--sticky-toolbar-height";
const SCROLL_OFFSET_GAP_PX = 16;
const STICKY_MEDIA_QUERY = "(min-width: 48rem)";

// Keeps anchored/focused targets below the real sticky toolbar and the sticky
// week tabs (app.css falls back to 5rem until this measures). The toolbar is
// sticky only from 48rem; the week tabs stick at every width and add their
// measured height to the same scroll offset. The tab element arrives through
// context and is observed directly with ResizeObserver.
function useStickyScrollOffset(active: boolean, weekTabs: HTMLElement | null) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!active || !el) return;
    const root = document.documentElement;
    const isSticky = () =>
      typeof window !== "undefined" && typeof window.matchMedia === "function"
        ? window.matchMedia(STICKY_MEDIA_QUERY).matches
        : true;
    const update = (): void => {
      const sticky = isSticky();
      const toolbarHeight = sticky ? el.offsetHeight : 0;
      const tabsHeight = weekTabs?.offsetHeight ?? 0;
      if (sticky) root.style.setProperty(TOOLBAR_HEIGHT_VAR, `${toolbarHeight}px`);
      else root.style.removeProperty(TOOLBAR_HEIGHT_VAR);
      root.style.setProperty(
        SCROLL_OFFSET_VAR,
        `${toolbarHeight + tabsHeight + SCROLL_OFFSET_GAP_PX}px`,
      );
    };
    const observer = new ResizeObserver(update);
    update();
    observer.observe(el);
    if (weekTabs) observer.observe(weekTabs);

    const mql =
      typeof window !== "undefined" && typeof window.matchMedia === "function"
        ? window.matchMedia(STICKY_MEDIA_QUERY)
        : null;
    mql?.addEventListener("change", update);
    window.addEventListener("resize", update);

    return () => {
      observer.disconnect();
      mql?.removeEventListener("change", update);
      window.removeEventListener("resize", update);
      root.style.removeProperty(TOOLBAR_HEIGHT_VAR);
      root.style.removeProperty(SCROLL_OFFSET_VAR);
    };
  }, [active, weekTabs]);
  return ref;
}

export function ReportToolbar({
  contextControls,
  sticky = false,
  layoutKey,
}: ReportToolbarProps): JSX.Element | null {
  const t = useTranslations("common");
  const weekTabs = useContext(StickyWeekTabsContext).element;
  const ref = useStickyScrollOffset(sticky && contextControls !== undefined, weekTabs);
  if (contextControls === undefined) return null;
  const frameClass = sticky ? REPORT_TOOLBAR_FRAME_STICKY_CLASS : REPORT_TOOLBAR_FRAME_CLASS;
  return (
    <div
      ref={ref}
      data-testid="report-toolbar"
      data-sticky-toolbar={sticky ? "true" : undefined}
      data-layout-key={layoutKey}
      data-layout-stability={layoutKey ? "position-size" : undefined}
      data-print-hide="true"
      role="group"
      aria-label={t("toolbar.contextControls")}
      className={`${frameClass} ${REPORT_TOOLBAR_ROW_CLASS} justify-start`}
    >
      {contextControls}
    </div>
  );
}

// Page-header document-action group (Save, Submit, …). Renders before the
// context bar in the DOM so keyboard focus hits document actions first.
export function DocumentActionGroup({ children }: { children: ReactNode }): JSX.Element {
  const t = useTranslations("common");
  return (
    <div
      role="group"
      aria-label={t("toolbar.documentActions")}
      data-print-hide="true"
      className="flex min-w-0 flex-wrap items-center justify-start gap-1.5 max-sm:grid max-sm:grid-cols-[repeat(auto-fit,minmax(min(100%,8rem),1fr))] max-sm:[&>*:last-child:nth-child(odd)]:col-span-full sm:justify-end"
    >
      {children}
    </div>
  );
}

interface ReportToolbarCenterLabelProps {
  readonly label: string;
  readonly detail: string;
}

// Shared header label (department + page descriptor) for head review and
// standalone weekly report — wording/styling live in one place.
export function ReportToolbarCenterLabel({
  label,
  detail,
}: ReportToolbarCenterLabelProps): JSX.Element {
  return (
    <div className="flex min-w-0 max-w-full flex-col gap-y-0.5 md:flex-row md:items-baseline md:gap-x-2">
      <span className="min-w-0 text-sm text-[var(--color-muted-foreground)] [overflow-wrap:anywhere] hyphens-auto">
        {label}
      </span>
      <span aria-hidden="true" className="hidden text-[var(--color-muted-foreground)] md:inline">
        &middot;
      </span>
      <span className="text-sm text-[var(--color-muted-foreground)] md:whitespace-nowrap">
        {detail}
      </span>
    </div>
  );
}
