"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@weeklyreport/ui/components/ui/sheet/sheet";
import { XIcon } from "lucide-react";
import type { ComponentProps, JSX, ReactNode } from "react";

import { useTranslations } from "../../../../i18n/provider";

type WindowProps = Pick<
  ComponentProps<typeof SheetContent>,
  "onInteractOutside" | "onEscapeKeyDown" | "onCloseAutoFocus" | "children"
> & { readonly title: string };

// The window opens on its heading: a field with the focus would raise the keyboard over the form.
function focusHeading(event: Event): void {
  if (!(event.target instanceof HTMLElement)) return;
  const heading =
    event.target.querySelector<HTMLElement>("[data-phone-heading]") ??
    event.target.querySelector<HTMLElement>("[data-phone-title]");
  if (!heading) return;
  event.preventDefault();
  heading.focus();
}

/** One record on the whole screen of a phone. */
export function PhoneWindow({ title, children, ...handlers }: WindowProps): JSX.Element {
  return (
    <Sheet open>
      <SheetContent
        side="bottom"
        showCloseButton={false}
        aria-describedby={undefined}
        onOpenAutoFocus={focusHeading}
        {...handlers}
        className="h-dvh gap-0 border-t-0 bg-popover p-0"
      >
        <SheetTitle className="sr-only" tabIndex={-1} data-phone-title="">
          {title}
        </SheetTitle>
        {children}
      </SheetContent>
    </Sheet>
  );
}

export function PhoneWindowHeading({
  title,
  subtitle,
  onClose,
}: Omit<PhoneWindowPageProps, "children" | "footer">): JSX.Element {
  const tc = useTranslations("common");
  return (
    <div className="sticky top-0 z-10 flex items-start gap-2 border-b border-border-subtle bg-popover py-3 pr-2 pl-4">
      <div className="grid min-h-11 min-w-0 flex-1 content-center">
        <p
          tabIndex={-1}
          data-phone-heading=""
          className="text-lg leading-6 font-semibold wrap-anywhere focus-visible:outline-none"
        >
          {title}
        </p>
        {subtitle ? <p className="text-compact text-muted-foreground">{subtitle}</p> : null}
      </div>
      <Button
        variant="bare"
        type="button"
        aria-label={tc("actions.close")}
        onClick={onClose}
        className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-foreground"
      >
        <XIcon aria-hidden="true" className="size-5" />
      </Button>
    </div>
  );
}

interface PhoneWindowPageProps {
  readonly title: string;
  readonly subtitle?: string | undefined;
  readonly onClose: () => void;
  readonly children: ReactNode;
  readonly footer?: ReactNode;
}

/** The heading and the one button stay in sight; the fields scroll between them. */
export function PhoneWindowPage(props: PhoneWindowPageProps): JSX.Element {
  return (
    <div className="flex min-h-dvh min-w-0 flex-col">
      <PhoneWindowHeading title={props.title} subtitle={props.subtitle} onClose={props.onClose} />
      <div className="grid min-w-0 flex-1 content-start gap-4 p-4">{props.children}</div>
      {props.footer ? (
        <div className="lead-item-actions sticky bottom-0 z-10 bg-popover p-4 [&>button]:w-full">
          {props.footer}
        </div>
      ) : null}
    </div>
  );
}
