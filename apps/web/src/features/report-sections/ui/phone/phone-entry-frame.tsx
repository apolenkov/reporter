"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import { Plus } from "lucide-react";
import type { JSX, MouseEvent, ReactNode } from "react";

import { useTranslations } from "../../../../i18n/provider";

/** Reserve the size-11 button and two spacing units between the text and its hit area. */
export const PHONE_ENTRY_FIELD = "pr-13";

interface PhoneEntryFrameProps {
  readonly week: "current" | "next";
  /** The open entry is a form of its own: the plus submits it. */
  readonly type: "button" | "submit";
  readonly disabled?: boolean | undefined;
  /** Returns false when there is nothing to add yet: the field takes the focus instead. */
  readonly onAdd: () => boolean;
  readonly children: ReactNode;
}

/** The entry field with its plus inside: the page below never moves while the lead types. */
export function PhoneEntryFrame(props: PhoneEntryFrameProps): JSX.Element {
  const { week, type, disabled = false, onAdd, children } = props;
  const t = useTranslations("leadOverview");
  const add = (event: MouseEvent<HTMLButtonElement>) => {
    if (onAdd()) return;
    event.preventDefault();
    event.currentTarget.parentElement?.querySelector("textarea")?.focus();
  };
  return (
    <div className="relative min-w-0">
      {children}
      <Button
        variant="bare"
        type={type}
        disabled={disabled}
        aria-label={t(week === "current" ? "ph.addCurrent" : "ph.addNext")}
        onClick={add}
        className="absolute top-0 right-0 inline-flex size-11 items-center justify-center rounded-md text-muted-foreground"
      >
        <Plus aria-hidden="true" className="size-5" />
      </Button>
    </div>
  );
}
