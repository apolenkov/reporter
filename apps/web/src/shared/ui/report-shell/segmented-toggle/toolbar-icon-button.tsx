import { Button } from "@weeklyreport/ui/components/ui/button";
import type { ComponentProps } from "react";
import type { JSX } from "react";

import { HintTooltip } from "../reason-tooltip";

// Single size/focus home for toolbar icon controls (`--toolbar-control-h`;
// rises to `--touch-target-min` below md — ui-control-density).
const TOOLBAR_ICON_BUTTON_CLASS =
  "inline-flex h-[var(--toolbar-control-h)] w-[var(--toolbar-control-h)] shrink-0 items-center justify-center rounded-full border transition-colors";

type ToolbarIconButtonProps = Omit<ComponentProps<"button">, "type"> & {
  readonly "aria-label": string;
  readonly busy?: boolean | undefined;
  /** Off for controls whose click opens a menu or sheet. */
  readonly hintOpenOnClick?: boolean | undefined;
  readonly hintSide?: ComponentProps<typeof HintTooltip>["side"];
};

export function ToolbarIconButton({
  title,
  className,
  children,
  busy,
  hintOpenOnClick = true,
  hintSide,
  ...rest
}: ToolbarIconButtonProps): JSX.Element {
  const hint = title ?? rest["aria-label"];
  const button = (
    <Button
      {...rest}
      variant="bare"
      type="button"
      busy={busy}
      replacesIcon
      className={
        className ? `${TOOLBAR_ICON_BUTTON_CLASS} ${className}` : TOOLBAR_ICON_BUTTON_CLASS
      }
    >
      {children}
    </Button>
  );
  return (
    <HintTooltip content={hint} openOnClick={hintOpenOnClick} side={hintSide}>
      {button}
    </HintTooltip>
  );
}
