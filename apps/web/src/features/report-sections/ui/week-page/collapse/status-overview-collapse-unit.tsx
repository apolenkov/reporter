"use client";

import { Badge } from "@weeklyreport/ui/components/ui/badge";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { ChevronDown } from "lucide-react";
import type { JSX } from "react";

import { useTranslations } from "../../../../../i18n/provider";

const COLLAPSE_CLASS = "ml-auto inline-flex size-11 shrink-0 items-center justify-center";

// The fold rests in the header, quiet and always in its place at the end of
// the controls: counts and starts grow to its left and never move it.
function collapseClass(state: { quiet: boolean }): string {
  if (!state.quiet) return COLLAPSE_CLASS;
  return `${COLLAPSE_CLASS} text-muted-foreground hover:text-foreground`;
}

export interface CollapseUnitProps {
  readonly quiet: boolean;
  readonly collapsed: boolean;
  readonly setCollapsed: (value: boolean) => void;
  readonly panelId: string;
  readonly name: string;
  /** Records that joined while the card was folded; the fold signals with this count. */
  readonly arrivals?: number;
}

function ArrivedCount({ arrivals }: { readonly arrivals: number }): JSX.Element {
  const t = useTranslations("leadOverview");
  return (
    <span
      role="status"
      aria-label={t("wp.newCount", { count: arrivals })}
      className="inline-flex min-h-11 shrink-0 items-center px-1"
      data-fold-arrivals=""
    >
      <Badge tone="gold" className="rounded-full px-2 leading-none">
        {arrivals}
      </Badge>
    </span>
  );
}

export function CollapseUnit(props: CollapseUnitProps): JSX.Element {
  const t = useTranslations("leadOverview");
  const arrivals = props.arrivals ?? 0;
  const slot = props.quiet
    ? "inline-flex shrink-0 justify-center max-md:empty:hidden md:w-10"
    : "contents";
  return (
    <>
      {/* A folded card keeps its records off screen; a live region beside the
          fold says how many joined while the lead was not looking. */}
      <span className={slot}>
        {props.collapsed && arrivals > 0 ? <ArrivedCount arrivals={arrivals} /> : null}
      </span>
      <Button
        variant="bare"
        type="button"
        className={collapseClass(props)}
        aria-label={t(props.collapsed ? "ln.ex" : "ln.co", { name: props.name })}
        data-unit-collapse=""
        aria-expanded={!props.collapsed}
        aria-controls={`${props.panelId}-body`}
        onClick={() => {
          props.setCollapsed(!props.collapsed);
        }}
      >
        <ChevronDown aria-hidden="true" className={props.collapsed ? "-rotate-90" : ""} />
      </Button>
    </>
  );
}
