import { LoaderCircle } from "lucide-react";
import type { ReactNode } from "react";

/** Labels used to size a button before its action runs. */
export interface ButtonLabels {
  /** For a text action, keep the wider of the two labels in both states. */
  pendingLabel?: string | undefined;
  /** Compound controls can have more than two labels and an icon. */
  reserveLabels?: readonly string[] | undefined;
  /** The caller removes its own leading icon while the action runs. */
  replacesIcon?: boolean | undefined;
}

interface Content extends ButtonLabels {
  readonly children: ReactNode;
  readonly busy: boolean;
  readonly size: string | null;
}

function spinnerClass({ size, replacesIcon, reserveLabels, children }: Content) {
  if (replacesIcon || reserveLabels?.length || size?.startsWith("icon") || !children) return "";
  if (size === "none") return "absolute bottom-0 start-1/2 size-1.5";
  // Place the indicator inside the existing padding, outside the flex flow.
  return size === "xs" ? "absolute start-px size-1.5" : "absolute start-0.5 size-2";
}

function sizingLabels({ reserveLabels, children, pendingLabel }: Content) {
  if (reserveLabels) return reserveLabels;
  if (!pendingLabel || pendingLabel === children) return [];
  return typeof children === "string" ? [children, pendingLabel] : [pendingLabel];
}

function SizingCopies({
  labels,
  input,
}: {
  readonly labels: readonly string[];
  readonly input: Content;
}) {
  const { busy, pendingLabel, children, reserveLabels } = input;
  const keepChildren = busy && pendingLabel && typeof children !== "string";
  return (
    <>
      {[...new Set(labels)].map((label) => (
        <span
          key={label}
          aria-hidden="true"
          data-reserve-label={label}
          className={`invisible col-start-1 row-start-1 h-0 min-w-0 overflow-hidden before:content-[attr(data-reserve-label)] ${reserveLabels ? "ps-6" : ""}`}
        />
      ))}
      {keepChildren ? (
        <span
          aria-hidden="true"
          className="invisible col-start-1 row-start-1 flex h-0 min-w-0 items-center gap-2 overflow-hidden"
        >
          {children}
        </span>
      ) : null}
    </>
  );
}

// Only the live label sets the height and accessible name. Sizing copies
// share one grid cell, with an extra icon slot only for compound actions.
/** Renders the active label and reserves space for its replacements. */
export function buttonContent(input: Content): ReactNode {
  const { busy, pendingLabel, children } = input;
  const labels = sizingLabels(input);
  const content = busy ? (
    <>
      <LoaderCircle
        aria-hidden="true"
        className={`animate-spin motion-reduce:animate-none ${spinnerClass(input)}`}
      />
      {pendingLabel ?? children}
    </>
  ) : (
    children
  );
  return labels.length > 0 ? (
    <span className="grid min-w-0 max-w-full grid-cols-[minmax(0,1fr)]">
      <SizingCopies labels={labels} input={input} />
      <span
        data-button-content=""
        className="col-start-1 row-start-1 flex min-w-0 items-center justify-center gap-2 [overflow-wrap:anywhere]"
      >
        {content}
      </span>
    </span>
  ) : (
    content
  );
}
