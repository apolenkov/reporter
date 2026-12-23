import { cn } from "@weeklyreport/ui/lib/utils";
import { cva, type VariantProps } from "class-variance-authority";
import type * as React from "react";

// Shared pill label: callers pick a semantic tone or keep a one-off surface
// through `tone="plain"` and their own classes.
const badgeVariants = cva(
  "inline-flex items-center rounded-[var(--radius-pill)] px-2.5 py-0.5 text-xs font-semibold",
  {
    variants: {
      tone: {
        plain: "",
        neutral: "bg-[var(--color-muted)] text-[var(--color-muted-foreground)]",
        success: "bg-[var(--color-success)] text-[var(--color-primary)]",
        destructive: "bg-[var(--color-destructive)] text-[var(--color-destructive-foreground)]",
        blocked: "bg-[var(--color-status-blocked-bg)] text-[var(--color-destructive)]",
        atRisk: "bg-[var(--color-status-at-risk-bg)] text-[var(--color-status-at-risk-fg)]",
        atRiskMuted: "bg-[var(--color-surface-muted)] text-[var(--color-status-at-risk-fg)]",
        primary: "border border-[var(--color-primary)]/40 text-[var(--color-primary)]",
        primarySolid: "bg-[var(--color-primary)] text-[var(--color-primary-foreground)]",
        brand: "bg-[var(--color-brand-accent)] text-[var(--color-primary-foreground)]",
        dangerSubtle:
          "bg-[var(--color-destructive-surface-subtle)] text-[var(--color-destructive)]",
        gold: "bg-[var(--color-brand-gold)] text-[var(--color-foreground)]",
        onTrack: "bg-[var(--color-chip-on-track-bg)] text-[var(--color-chip-on-track-text)]",
      },
    },
    defaultVariants: {
      tone: "neutral",
    },
  },
);

type BadgeProps = React.ComponentProps<"span"> & VariantProps<typeof badgeVariants>;

/** Small status or category label; `tone` carries the semantic colour pair. */
function Badge({ className, tone = "neutral", ...props }: Readonly<BadgeProps>): React.JSX.Element {
  return (
    <span
      data-slot="badge"
      data-tone={tone ?? "neutral"}
      className={cn(badgeVariants({ tone }), className)}
      {...props}
    />
  );
}

export { Badge, badgeVariants };
