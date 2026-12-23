"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import { useUiText } from "@weeklyreport/ui/lib/ui-text";
import { cn } from "@weeklyreport/ui/lib/utils";
import { RefreshCw, TriangleAlert } from "lucide-react";
import * as React from "react";

type Heading = "h1" | "h2" | "h3" | "p";

type EmptyStateProps = Omit<React.ComponentProps<"div">, "title"> & {
  readonly title: React.ReactNode;
  readonly description?: React.ReactNode;
  readonly icon?: React.ReactNode;
  /** What to do next: create the first record or clear the filter. */
  readonly action?: React.ReactNode;
  readonly heading?: Heading;
};

/** Says that there is nothing to show, why, and what to do next. */
export function EmptyState({
  title,
  description,
  icon,
  action,
  heading: Title = "p",
  className,
  ...props
}: Readonly<EmptyStateProps>): React.JSX.Element {
  return (
    <div
      data-slot="empty-state"
      className={cn(
        "flex flex-col items-center gap-1 rounded-lg border border-dashed border-border bg-surface-empty px-4 py-10 text-center break-words hyphens-auto sm:px-6",
        className,
      )}
      {...props}
    >
      {icon ? (
        <div
          aria-hidden="true"
          className="mb-2 flex size-10 items-center justify-center rounded-full bg-muted text-muted-foreground"
        >
          {icon}
        </div>
      ) : null}
      <Title className="text-base font-semibold text-foreground">{title}</Title>
      {description ? <div className="text-sm text-muted-foreground">{description}</div> : null}
      {action ? <div className="mt-3">{action}</div> : null}
    </div>
  );
}

type ErrorStateProps = Omit<React.ComponentProps<"div">, "title"> & {
  readonly title: React.ReactNode;
  readonly description?: React.ReactNode;
  readonly heading?: Heading;
  readonly onRetry?: (() => void) | undefined;
  readonly retrying?: boolean | undefined;
  readonly retryLabel?: string | undefined;
};

/** Says that loading failed and offers to repeat it; stays until the repeat succeeds. */
export function ErrorState({
  title,
  description,
  heading: Title = "p",
  onRetry,
  retrying = false,
  retryLabel,
  className,
  ...props
}: Readonly<ErrorStateProps>): React.JSX.Element {
  const text = useUiText();
  const titleId = React.useId();
  return (
    <div
      data-slot="error-state"
      role="alert"
      aria-labelledby={titleId}
      className={cn(
        "flex flex-col items-start gap-3 rounded-lg border border-border bg-card p-4",
        className,
      )}
      {...props}
    >
      <div className="flex items-start gap-3">
        <TriangleAlert aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-destructive" />
        <div className="min-w-0">
          <Title id={titleId} className="font-semibold text-foreground">
            {title}
          </Title>
          {description ? <div className="text-sm text-muted-foreground">{description}</div> : null}
        </div>
      </div>
      {onRetry ? (
        <Button type="button" busy={retrying} onClick={onRetry}>
          {retrying ? null : <RefreshCw aria-hidden="true" />}
          {retryLabel ?? text.retry}
        </Button>
      ) : null}
    </div>
  );
}
