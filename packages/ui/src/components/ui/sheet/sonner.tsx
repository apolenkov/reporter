"use client";

import {
  CircleCheckIcon,
  InfoIcon,
  Loader2Icon,
  OctagonXIcon,
  TriangleAlertIcon,
} from "lucide-react";
import { type JSX, useEffect } from "react";
import { toast, Toaster as Sonner, type ToasterProps, useSonner } from "sonner";

import { useUiText } from "../../../lib/ui-text";

/** An error stays until the user closes it, unless its caller chose a duration. */
function useLastingErrors(): void {
  const { toasts } = useSonner();
  useEffect(() => {
    for (const { id, type, title, duration } of toasts) {
      if (type === "error" && duration === undefined) {
        toast.error(title, { id, duration: Number.POSITIVE_INFINITY, closeButton: true });
      }
    }
  }, [toasts]);
}

const TOAST_ICONS = {
  success: <CircleCheckIcon className="size-4" />,
  info: <InfoIcon className="size-4" />,
  warning: <TriangleAlertIcon className="size-4" />,
  error: <OctagonXIcon className="size-4" />,
  loading: <Loader2Icon className="size-4 animate-spin motion-reduce:animate-none" />,
};

const TOAST_STYLE = {
  "--normal-bg": "var(--color-popover)",
  "--normal-text": "var(--color-popover-foreground)",
  "--normal-border": "var(--color-border)",
  "--success-bg": "var(--color-success)",
  "--success-text": "var(--color-success-foreground)",
  "--success-border": "var(--color-success-foreground)",
  "--border-radius": "var(--radius)",
  zIndex: "var(--layer-toast)",
};

/** Global toast host for the current light design surface. */
const Toaster = ({
  theme: themeOverride,
  style: styleOverride,
  ...props
}: Readonly<ToasterProps>): JSX.Element => {
  const { close } = useUiText();
  useLastingErrors();
  return (
    <Sonner
      theme={themeOverride ?? "light"}
      // An open dialog turns pointer events off for the page; a visible notice
      // stays usable, while a stacked hidden one must not catch presses.
      toastOptions={{
        closeButtonAriaLabel: close,
        className: "data-[visible=true]:pointer-events-auto",
      }}
      icons={TOAST_ICONS}
      style={{ ...TOAST_STYLE, ...styleOverride }}
      {...props}
    />
  );
};

export { Toaster };
