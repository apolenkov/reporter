import type { JSX } from "react";
type TabCountTone = "destructive" | "neutral";

interface TabCountPillProps {
  readonly ariaLabel: string;
  readonly count: number;
  readonly testId?: string;
  readonly unavailable?: boolean;
  readonly tone?: TabCountTone | undefined;
}

const MAX_BADGE_COUNT = 99;

const TONE_CLASS: Readonly<Record<TabCountTone, string>> = {
  destructive: "bg-[var(--color-destructive)] text-[var(--color-destructive-foreground)]",
  neutral: "bg-[var(--color-muted)] text-[var(--color-muted-foreground)]",
};

function formatTabCount(count: number): string {
  if (count > MAX_BADGE_COUNT) return `${MAX_BADGE_COUNT}+`;
  return String(count);
}

// Anchored to the label's trailing edge (left-full) so it never covers the
// label's last letter, and absolute so it adds no width to the tab.
export function TabCountPill({
  ariaLabel,
  count,
  testId,
  unavailable = false,
  tone = "destructive",
}: TabCountPillProps): JSX.Element | null {
  const safeCount = Math.max(0, count);
  const visible = unavailable || safeCount > 0;
  if (!visible) return null;

  return (
    <>
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute left-full ml-0.5 -top-2 inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-xs font-bold leading-none tracking-normal shadow-[0_0.0625rem_0.125rem_var(--color-border-strong)] ring-1 ring-[var(--color-card)] ${TONE_CLASS[tone]}`}
        data-testid={testId}
      >
        {unavailable ? "!" : formatTabCount(safeCount)}
      </span>
      <span className="sr-only">{ariaLabel}</span>
    </>
  );
}
