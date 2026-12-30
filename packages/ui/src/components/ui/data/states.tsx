"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import { useUiText } from "@weeklyreport/ui/lib/ui-text";
import { cn } from "@weeklyreport/ui/lib/utils";
import { RefreshCw, TriangleAlert } from "lucide-react";
import * as React from "react";

type Heading = "h1" | "h2" | "h3" | "p";

const EMPTY_STATE_SIZES = {
  default: {
    box: "rounded-lg border border-dashed border-border bg-surface-empty py-10",
    title: "text-base font-semibold text-foreground",
  },
  /** A one-line note inside a section, a column or a list. */
  compact: { box: "py-6", title: "text-sm text-muted-foreground" },
} as const;

type EmptyStateProps = Omit<React.ComponentProps<"div">, "title"> & {
  readonly title: React.ReactNode;
  readonly description?: React.ReactNode;
  readonly icon?: React.ReactNode;
  /** What to do next: create the first record or clear the filter. */
  readonly action?: React.ReactNode;
  readonly heading?: Heading;
  readonly size?: keyof typeof EMPTY_STATE_SIZES;
};

function EmptyStateIcon({ children }: Readonly<{ children: React.ReactNode }>): React.JSX.Element {
  return (
    <div
      aria-hidden="true"
      className="mb-2 flex size-10 items-center justify-center rounded-full bg-muted text-muted-foreground"
    >
      {children}
    </div>
  );
}

/** Says that there is nothing to show, why, and what to do next. */
export function EmptyState({
  title,
  description,
  icon,
  action,
  heading: Title = "p",
  size = "default",
  className,
  ...props
}: Readonly<EmptyStateProps>): React.JSX.Element {
  const sizing = EMPTY_STATE_SIZES[size];
  return (
    <div
      data-slot="empty-state"
      className={cn(
        "flex flex-col items-center min-w-0 gap-1 px-4 text-center [overflow-wrap:anywhere] sm:px-6",
        sizing.box,
        className,
      )}
      {...props}
    >
      {icon ? <EmptyStateIcon>{icon}</EmptyStateIcon> : null}
      <Title className={sizing.title}>{title}</Title>
      {description ? <div className="text-sm text-muted-foreground">{description}</div> : null}
      {action ? <div className="mt-3">{action}</div> : null}
    </div>
  );
}

const ERROR_STATE_SIZES = {
  default: {
    box: "flex-col items-start gap-3 p-4",
    title: "font-semibold text-foreground",
    button: { variant: "default", size: "default" },
  },
  /** A one-line failure inside a section, a column or a list. */
  compact: {
    box: "flex-row flex-wrap items-center justify-between gap-2 p-3",
    title: "text-sm text-foreground",
    button: { variant: "outline", size: "sm" },
  },
} as const;

type ErrorStateProps = Omit<React.ComponentProps<"div">, "title"> & {
  readonly title: React.ReactNode;
  readonly description?: React.ReactNode;
  readonly heading?: Heading;
  readonly onRetry?: (() => void) | undefined;
  readonly retrying?: boolean | undefined;
  readonly retryLabel?: string | undefined;
  /** Lets the caller move focus to the retry button. */
  readonly retryRef?: React.Ref<HTMLButtonElement> | undefined;
  /** A second way out, next to the retry button. */
  readonly action?: React.ReactNode;
  readonly size?: keyof typeof ERROR_STATE_SIZES;
};

type ErrorMessageProps = Pick<ErrorStateProps, "title" | "description"> & {
  readonly titleId: string;
  readonly heading: Heading;
  readonly titleClass: string;
};

function ErrorMessage({
  titleId,
  heading: Title,
  titleClass,
  title,
  description,
}: Readonly<ErrorMessageProps>): React.JSX.Element {
  return (
    <div className="flex max-w-full min-w-0 items-start gap-3">
      <TriangleAlert aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-destructive" />
      <div className="error-message-text min-w-0">
        <Title id={titleId} className={titleClass}>
          {title}
        </Title>
        {description ? <div className="text-sm text-muted-foreground">{description}</div> : null}
      </div>
    </div>
  );
}

interface RetryButtonProps {
  readonly onRetry: () => void;
  readonly retrying: boolean;
  readonly label: string;
  readonly buttonRef: React.Ref<HTMLButtonElement> | undefined;
  readonly look: (typeof ERROR_STATE_SIZES)[keyof typeof ERROR_STATE_SIZES]["button"];
}

type ErrorActionsProps = Pick<
  ErrorStateProps,
  "onRetry" | "retrying" | "retryLabel" | "retryRef" | "action"
> &
  Pick<RetryButtonProps, "look">;

function ErrorActions({
  onRetry,
  retrying = false,
  retryLabel,
  retryRef,
  action,
  look,
}: Readonly<ErrorActionsProps>): React.JSX.Element {
  const text = useUiText();
  const button = onRetry ? (
    <RetryButton
      onRetry={onRetry}
      retrying={retrying}
      label={retryLabel ?? text.retry}
      buttonRef={retryRef}
      look={look}
    />
  ) : null;
  return (
    <div className={action ? "flex flex-wrap gap-2" : "contents"}>
      {button}
      {action}
    </div>
  );
}

function RetryButton({
  onRetry,
  retrying,
  label,
  buttonRef,
  look,
}: RetryButtonProps): React.JSX.Element {
  return (
    <Button ref={buttonRef} type="button" {...look} busy={retrying} replacesIcon onClick={onRetry}>
      {retrying ? null : <RefreshCw aria-hidden="true" />}
      {label}
    </Button>
  );
}

/** Says that loading failed and offers to repeat it; stays until the repeat succeeds. */
export function ErrorState({
  title,
  description,
  heading = "p",
  size = "default",
  className,
  ...others
}: Readonly<ErrorStateProps>): React.JSX.Element {
  const { onRetry, retrying, retryLabel, retryRef, action, ...props } = others;
  const actions = { onRetry, retrying, retryLabel, retryRef, action };
  const message = { title, description, heading };
  const titleId = React.useId();
  const sizing = ERROR_STATE_SIZES[size];
  return (
    <div
      data-slot="error-state"
      role="alert"
      aria-labelledby={titleId}
      className={cn("flex rounded-lg border border-border bg-card", sizing.box, className)}
      {...props}
    >
      <ErrorMessage titleId={titleId} titleClass={sizing.title} {...message} />
      <ErrorActions {...actions} look={sizing.button} />
    </div>
  );
}
