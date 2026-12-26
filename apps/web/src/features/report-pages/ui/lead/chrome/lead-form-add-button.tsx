import { Button } from "@weeklyreport/ui/components/ui/button";
import type { ComponentProps, ReactNode } from "react";
import type { JSX } from "react";

import { preloadLeadFormDialogs } from "./lazy/lead-form-dialogs-lazy";

interface LeadFormAddButtonProps extends Pick<
  ComponentProps<"button">,
  "disabled" | "onClick" | "title"
> {
  readonly children: ReactNode;
}

export function LeadFormAddButton({
  children,
  disabled,
  onClick,
  title,
}: Readonly<LeadFormAddButtonProps>): JSX.Element {
  return (
    <Button
      type="button"
      variant="outline"
      size="touch"
      className="min-w-34"
      onPointerEnter={preloadLeadFormDialogs}
      onFocus={preloadLeadFormDialogs}
      onClick={(event) => {
        preloadLeadFormDialogs();
        onClick?.(event);
      }}
      // Stays reachable, so the title can say why nothing can be added.
      aria-disabled={disabled}
      title={title}
    >
      {children}
    </Button>
  );
}
