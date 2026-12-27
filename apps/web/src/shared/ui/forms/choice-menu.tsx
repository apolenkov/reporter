"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@weeklyreport/ui/components/ui/dropdown-menu";
import { ChevronDown } from "lucide-react";
import type { ComponentProps, JSX, ReactNode } from "react";

interface ChoiceMenuOption<T extends string> {
  readonly value: T;
  readonly label: string;
  readonly icon?: ReactNode;
}

interface ChoiceMenuProps<T extends string> {
  /** What is being chosen, for a screen reader; the current choice is added to it. */
  readonly label: string;
  /** Shown while nothing is chosen. */
  readonly placeholder: string;
  readonly options: readonly ChoiceMenuOption<T>[];
  readonly value?: T | null;
  readonly disabled: boolean;
  readonly describedBy?: string | undefined;
  readonly trigger?: Partial<ComponentProps<"button">> & { readonly "data-plan-outcome"?: string };
  readonly onChoose: (value: T) => void;
}

function ChoiceTrigger<T extends string>(props: ChoiceMenuProps<T>): JSX.Element {
  const { options, value = null } = props;
  const shown = options.find((option) => option.value === value)?.label ?? props.placeholder;
  return (
    <DropdownMenuTrigger asChild>
      <Button
        type="button"
        variant="outline"
        {...props.trigger}
        disabled={props.disabled}
        aria-label={`${props.label}: ${shown}`}
        aria-describedby={props.describedBy}
        className="min-h-11 w-full justify-between gap-2 rounded-md px-3 text-sm font-medium"
      >
        <span className="truncate">{shown}</span>
        <ChevronDown aria-hidden="true" className="size-4 shrink-0" />
      </Button>
    </DropdownMenuTrigger>
  );
}

/** One field that opens the list of answers, instead of a row of buttons. */
export function ChoiceMenu<T extends string>(props: ChoiceMenuProps<T>): JSX.Element {
  return (
    <DropdownMenu>
      <ChoiceTrigger {...props} />
      <DropdownMenuContent
        align="end"
        aria-label={props.label}
        className="w-(--radix-dropdown-menu-trigger-width) min-w-52"
      >
        {props.options.map((option) => (
          <DropdownMenuItem
            key={option.value}
            className="min-h-11"
            onSelect={() => {
              props.onChoose(option.value);
            }}
          >
            {option.icon}
            {option.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
