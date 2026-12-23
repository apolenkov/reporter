import { Button } from "@weeklyreport/ui/components/ui/button";
import type { ComponentProps } from "react";
import type { JSX } from "react";

// Single size/focus home for toolbar icon controls (`--toolbar-control-h`;
// rises to `--touch-target-min` below md — ui-control-density).
const TOOLBAR_ICON_BUTTON_CLASS =
  "inline-flex h-[var(--toolbar-control-h)] w-[var(--toolbar-control-h)] shrink-0 items-center justify-center rounded-full border transition-colors";

type ToolbarIconButtonProps = Omit<ComponentProps<"button">, "type"> & {
  readonly "aria-label": string;
  readonly busy?: boolean | undefined;
};

export function ToolbarIconButton({
  title,
  className,
  children,
  busy,
  ...rest
}: ToolbarIconButtonProps): JSX.Element {
  return (
    <Button
      {...rest}
      variant="bare"
      type="button"
      busy={busy}
      title={title ?? rest["aria-label"]}
      className={
        className ? `${TOOLBAR_ICON_BUTTON_CLASS} ${className}` : TOOLBAR_ICON_BUTTON_CLASS
      }
    >
      {children}
    </Button>
  );
}
