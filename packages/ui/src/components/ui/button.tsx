import { cn } from "@weeklyreport/ui/lib/utils";
import { cva, type VariantProps } from "class-variance-authority";
import { LoaderCircle } from "lucide-react";
import { Slot } from "radix-ui";
import type * as React from "react";

const PAINTED_CLASS =
  "btn-press inline-flex max-w-full shrink-0 items-center justify-center gap-2 rounded-pill border border-transparent text-center font-semibold transition-colors aria-invalid:border-destructive [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4";

// A painted button that cannot act shows the neutral disabled pair at full
// opacity; fading the variant's own paint below AA is what this replaces.
// aria-disabled buttons keep pointer events, so the hover paints are pinned too.
const UNAVAILABLE_PAINT_CLASS =
  "disabled:border-transparent disabled:bg-disabled disabled:text-disabled-foreground aria-disabled:border-transparent aria-disabled:bg-disabled aria-disabled:text-disabled-foreground aria-disabled:hover:bg-disabled aria-disabled:hover:text-disabled-foreground";

// A bare button wears the caller's surface, so the caller keeps fading it.
const UNAVAILABLE_FADE_CLASS =
  "disabled:opacity-(--opacity-disabled) aria-disabled:opacity-(--opacity-disabled)";

/** Generates the shared visual contract for button variant and size combinations. */
const buttonVariants = cva(
  "cursor-pointer disabled:pointer-events-none aria-disabled:cursor-not-allowed aria-busy:cursor-wait",
  {
    variants: {
      variant: {
        /** No paint of its own: rows, tiles, disclosures and chips that the caller styles. */
        bare: "",
        default: "bg-brand-accent text-primary-foreground hover:bg-primary",
        destructive: "bg-destructive text-destructive-foreground hover:bg-destructive/90",
        "destructive-outline":
          "border-destructive bg-card text-destructive hover:bg-status-blocked-bg",
        outline: "border-input bg-card text-foreground hover:bg-surface-hover",
        secondary: "bg-secondary text-secondary-foreground hover:bg-secondary/80",
        ghost: "text-foreground hover:bg-accent hover:text-accent-foreground",
        link: "text-primary underline-offset-4 hover:underline",
      },
      // Every size grows to the 44px touch target on a phone.
      size: {
        none: "",
        default: "min-h-9 px-4 py-1.5 text-sm max-md:min-h-(--touch-target-min)",
        xs: "min-h-6 gap-1 px-2 text-compact max-md:min-h-(--touch-target-min) [&_svg:not([class*='size-'])]:size-3",
        sm: "min-h-8 gap-1.5 px-3 py-1 text-compact max-md:min-h-(--touch-target-min)",
        touch: "min-h-(--touch-target-min) min-w-(--touch-target-min) px-4 py-2 text-sm",
        icon: "size-9 max-md:size-(--touch-target-min)",
        "icon-sm": "size-8 max-md:size-(--touch-target-min)",
        "icon-touch": "size-(--touch-target-min)",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

type ButtonProps = React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
    /** The action is running: a spinner shows, focus stays, further clicks do nothing. */
    busy?: boolean | undefined;
    /** Keep the same width across localized action labels, including the spinner. */
    reserveLabels?: readonly string[] | undefined;
    onUnavailable?: () => void;
  };

function buttonClassName({
  variant,
  size,
  className,
}: Pick<ButtonProps, "variant" | "size" | "className">): string {
  return cn(
    variant !== "bare" && PAINTED_CLASS,
    variant === "bare" ? UNAVAILABLE_FADE_CLASS : UNAVAILABLE_PAINT_CLASS,
    buttonVariants({ variant, size, className }),
  );
}

function isUnavailable(busy: boolean, ariaDisabled: ButtonProps["aria-disabled"]): boolean {
  return busy || ariaDisabled === true || ariaDisabled === "true";
}

interface ClickGate {
  busy: boolean;
  unavailable: boolean;
  onClick: ButtonProps["onClick"];
  onUnavailable: ButtonProps["onUnavailable"];
}

/** An unavailable button stays focusable, so its clicks are swallowed here. */
function gatedClick({ busy, unavailable, onClick, onUnavailable }: ClickGate) {
  return (event: React.MouseEvent<HTMLButtonElement>): void => {
    if (unavailable) {
      event.preventDefault();
      if (!busy) onUnavailable?.();
      return;
    }
    onClick?.(event);
  };
}

function SpinningContent({ children }: Readonly<React.PropsWithChildren>): React.JSX.Element {
  return (
    <>
      <LoaderCircle aria-hidden="true" className="animate-spin motion-reduce:animate-none" />
      {children}
    </>
  );
}

// The labels share a grid cell. Only the live content sets the height and
// accessible name. The extra space fits the 1rem spinner and its 0.5rem gap.
function buttonContent({
  children,
  busy,
  reserveLabels,
}: Readonly<Pick<ButtonProps, "children" | "busy" | "reserveLabels">>): React.ReactNode {
  const content = busy ? <SpinningContent>{children}</SpinningContent> : children;
  return reserveLabels?.length ? (
    <span className="grid min-w-0 max-w-full grid-cols-[minmax(0,1fr)]">
      {[...new Set(reserveLabels)].map((label) => (
        <span
          key={label}
          aria-hidden="true"
          data-reserve-label={label}
          className="invisible col-start-1 row-start-1 h-0 min-w-0 overflow-hidden ps-6 before:content-[attr(data-reserve-label)]"
        />
      ))}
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

function busyAria(
  state: Pick<ClickGate, "busy" | "unavailable">,
  props: Pick<ButtonProps, "aria-busy" | "aria-disabled">,
): Pick<ButtonProps, "aria-busy" | "aria-disabled"> {
  return {
    "aria-busy": state.busy ? true : props["aria-busy"],
    "aria-disabled": state.unavailable ? true : props["aria-disabled"],
  };
}

/**
 * Primary action control; set asChild to render via Slot instead of a button.
 */
function Button({
  className,
  variant = "default",
  size = variant === "bare" ? "none" : "default",
  asChild = false,
  busy = false,
  reserveLabels,
  onUnavailable,
  onClick,
  children,
  ...props
}: Readonly<ButtonProps>): React.JSX.Element {
  const Comp = asChild ? Slot.Root : "button";
  const unavailable = isUnavailable(busy, props["aria-disabled"]);

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={buttonClassName({ variant, size, className })}
      {...props}
      {...busyAria({ busy, unavailable }, props)}
      onClick={gatedClick({ busy, unavailable, onClick, onUnavailable })}
    >
      {asChild ? children : buttonContent({ busy, reserveLabels, children })}
    </Comp>
  );
}

export { Button };
