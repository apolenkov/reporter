"use client";
import type { CanonicalStatus, UnbackedMark } from "@weeklyreport/shared";
import { ChevronDown } from "lucide-react";
import {
  createContext,
  type JSX,
  type ReactNode,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { statusDotClassName, statusLabel } from "../../../../shared/lib/status/status-presentation";

export interface WeekStatusMarkProps {
  readonly status: CanonicalStatus;
  readonly unbackedMark?: UnbackedMark | null | undefined;
  /** Keeps the room of the arrow while another form is open. */
  readonly steady?: boolean;
}

const MARK_STATUS = { red: "blocked", yellow: "at-risk" } as const satisfies Record<
  UnbackedMark,
  CanonicalStatus
>;

// A mark counts for nothing without its risk, so the lead must see it said aloud
// unless the product already stands at that status or a worse one.
function isMarkHidden(status: CanonicalStatus, mark: UnbackedMark): boolean {
  return status === "blocked" || status === MARK_STATUS[mark];
}

/** A dot and a word for every status; a mark without a risk replaces the word it lost. */
function StatusLabel({ status, unbackedMark }: WeekStatusMarkProps): JSX.Element {
  const locale = useAppLocale();
  const t = useTranslations("leadOverview");
  if (unbackedMark != null && !isMarkHidden(status, unbackedMark))
    return (
      <span className="inline-flex min-w-0 items-center gap-1.5 text-compact text-muted-foreground">
        <span
          aria-hidden="true"
          className={`size-2 shrink-0 rounded-full ${statusDotClassName(MARK_STATUS[unbackedMark])}`}
        />
        <span>{t(`mark.${unbackedMark}`)}</span>
      </span>
    );
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5 text-compact text-muted-foreground">
      <span
        aria-hidden="true"
        className={`size-2 shrink-0 rounded-full ${statusDotClassName(status)}`}
      />
      <span>{statusLabel(status, "screen", locale)}</span>
      {unbackedMark == null ? null : <span className="sr-only"> {t(`mark.${unbackedMark}`)}</span>}
    </span>
  );
}

export const UnitStatusEditor = createContext<ReactNode>(null);

const OWN_LAYER = "[role=menu],[role=dialog],[data-radix-popper-content-wrapper]";

/** Leaving the panel or Escape closes it; its own menus and dialogs count as inside. */
function useStatusPanel() {
  const panel = useRef<HTMLDetailsElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    function leave({ target }: Event): void {
      if (!(target instanceof Element) || target.closest(OWN_LAYER)) return;
      if (!panel.current?.contains(target)) setOpen(false);
    }
    function escape(event: KeyboardEvent): void {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      setOpen(false);
      panel.current?.querySelector("summary")?.focus();
    }
    document.addEventListener("pointerdown", leave);
    document.addEventListener("focusin", leave);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", leave);
      document.removeEventListener("focusin", leave);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  return { panel, open, setOpen };
}

function StatusPanel({ children }: { readonly children: ReactNode }): JSX.Element {
  return (
    <div className="absolute top-full left-0 z-20 w-max max-w-[calc(100vw-3.5rem)] md:min-w-120 rounded-lg border border-border bg-popover p-3 shadow-md print:hidden">
      {children}
    </div>
  );
}

export function WeekStatusMark(props: WeekStatusMarkProps): JSX.Element {
  const t = useTranslations("leadHeader");
  const { panel, open, setOpen } = useStatusPanel();
  const editor = useContext(UnitStatusEditor);
  const label = <StatusLabel {...props} />;
  if (!editor) return props.steady ? <span className="pr-4.5">{label}</span> : label;
  return (
    <details
      ref={panel}
      open={open}
      className="relative min-w-0 max-w-full"
      data-unit-status=""
      onToggle={(event) => {
        setOpen(event.currentTarget.open);
      }}
    >
      <summary
        title={t("toolbar.setStatuses")}
        className="flex min-h-11 cursor-pointer list-none items-center gap-1 text-compact [&::-webkit-details-marker]:hidden"
      >
        {label}
        <ChevronDown aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
      </summary>
      {open && <StatusPanel>{editor}</StatusPanel>}
    </details>
  );
}
