import { Button } from "@weeklyreport/ui/components/ui/button";
import Link from "next/link";
import { type JSX, type ReactNode, useId } from "react";

interface PageStateLink {
  readonly href: string;
  readonly label: string;
}

interface PageStateProps {
  readonly title: string;
  /** Heading level; nested states keep the page's single h1. */
  readonly titleAs?: "h1" | "h2" | undefined;
  /** One sentence: what happened and what to do next; absent while that is not known. */
  readonly description?: ReactNode;
  /** The first link is the main action unless the page offers a button. */
  readonly links?: readonly PageStateLink[];
  readonly action?: {
    readonly label: string;
    readonly onAction: () => void;
    readonly status?: string | undefined;
  };
  readonly retry?: {
    readonly label: string;
    readonly onRetry: () => void;
    readonly pendingLabel?: string;
    readonly retrying?: boolean;
  };
}

interface PageStateActionsProps {
  readonly links: readonly PageStateLink[];
  readonly retry: PageStateProps["retry"];
  readonly action: PageStateProps["action"];
}

function primaryButton({ retry, action }: Omit<PageStateActionsProps, "links">) {
  if (retry) {
    return {
      label: retry.label,
      busy: retry.retrying,
      pendingLabel: retry.pendingLabel,
      onClick: retry.onRetry,
    };
  }
  if (action) {
    return {
      label: action.label,
      busy: undefined,
      pendingLabel: undefined,
      onClick: action.onAction,
    };
  }
  return undefined;
}

function PageStateActions({ links, retry, action }: PageStateActionsProps) {
  const button = primaryButton({ retry, action });
  return (
    <div className="mt-3 flex flex-wrap justify-center gap-3">
      {button ? (
        <Button
          type="button"
          size="touch"
          busy={button.busy}
          pendingLabel={button.pendingLabel}
          onClick={button.onClick}
        >
          {button.label}
        </Button>
      ) : null}
      {links.map(({ href, label }, index) => (
        <Button
          key={href}
          asChild
          size="touch"
          variant={index === 0 && !button ? "default" : "outline"}
        >
          <Link href={href}>{label}</Link>
        </Button>
      ))}
    </div>
  );
}

/** A whole page without its content: not found, no access, nothing yet or a failed load. */
export function PageState({
  title,
  titleAs = "h1",
  description,
  links = [],
  retry,
  action,
}: PageStateProps): JSX.Element {
  const titleId = useId();
  const Heading = titleAs;
  return (
    <div
      role={retry ? "alert" : undefined}
      aria-labelledby={retry ? titleId : undefined}
      className="mx-auto flex w-full max-w-md flex-col items-center gap-3 px-4 py-16 text-center"
    >
      <Heading id={titleId} className="text-2xl font-semibold tracking-tight text-foreground">
        {title}
      </Heading>
      {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
      <PageStateActions links={links} retry={retry} action={action} />
      {action && !retry ? (
        <p role="status" className="text-sm text-muted-foreground">
          {action.status}
        </p>
      ) : null}
    </div>
  );
}
