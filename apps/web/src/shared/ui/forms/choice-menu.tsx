"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@weeklyreport/ui/components/ui/dropdown-menu";
import { ChevronDown } from "lucide-react";
import { type ComponentProps, type JSX, type ReactNode, type RefObject, useRef } from "react";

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
  /** The chosen answer keeps its icon in the field. */
  readonly showIcon?: boolean;
  readonly disabled: boolean;
  readonly describedBy?: string | undefined;
  readonly trigger?: Partial<ComponentProps<"button">> & { readonly "data-plan-outcome"?: string };
  readonly onChoose: (value: T) => void;
}

function ChoiceTrigger<T extends string>({
  fieldRef,
  ...props
}: ChoiceMenuProps<T> & { readonly fieldRef: RefObject<HTMLButtonElement | null> }): JSX.Element {
  const { options, value = null } = props;
  const chosen = options.find((option) => option.value === value);
  const shown = chosen?.label ?? props.placeholder;
  return (
    <DropdownMenuTrigger asChild>
      <Button
        type="button"
        variant="outline"
        {...props.trigger}
        ref={fieldRef}
        disabled={props.disabled}
        aria-label={`${props.label}: ${shown}`}
        aria-describedby={props.describedBy}
        className="min-h-11 w-full justify-between gap-2 rounded-md px-3 text-sm font-medium"
      >
        {props.showIcon ? chosen?.icon : null}
        <span className={props.showIcon ? "min-w-0 flex-1 truncate text-left" : "truncate"}>
          {shown}
        </span>
        <ChevronDown aria-hidden="true" className="size-4 shrink-0" />
      </Button>
    </DropdownMenuTrigger>
  );
}

interface ChoiceListProps<T extends string> {
  readonly label: string;
  readonly options: readonly ChoiceMenuOption<T>[];
  readonly onChoose: (value: T) => void;
  readonly onClosed: (event: Event) => void;
}

function ChoiceList<T extends string>(props: ChoiceListProps<T>): JSX.Element {
  return (
    <DropdownMenuContent
      align="end"
      aria-label={props.label}
      className="w-(--radix-dropdown-menu-trigger-width) min-w-52"
      onCloseAutoFocus={props.onClosed}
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
  );
}

/** One field that opens the list of answers, instead of a row of buttons. */
export function ChoiceMenu<T extends string>(props: ChoiceMenuProps<T>): JSX.Element {
  const field = useRef<HTMLButtonElement>(null);
  const chosen = useRef<T | null>(null);
  // The answer runs after the list is gone and the field has the cursor again,
  // so a form that the answer opens can take the cursor and give it back.
  const finish = (event: Event) => {
    event.preventDefault();
    field.current?.focus();
    const answer = chosen.current;
    chosen.current = null;
    if (answer !== null) props.onChoose(answer);
  };
  return (
    <DropdownMenu>
      <ChoiceTrigger {...props} fieldRef={field} />
      <ChoiceList
        label={props.label}
        options={props.options}
        onChoose={(answer) => {
          chosen.current = answer;
        }}
        onClosed={finish}
      />
    </DropdownMenu>
  );
}
