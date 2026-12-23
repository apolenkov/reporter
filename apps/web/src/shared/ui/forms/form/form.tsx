"use client";

import type { ComponentProps, JSX, SubmitEvent } from "react";
import { flushSync } from "react-dom";

type FormProps = Omit<ComponentProps<"form">, "onSubmit" | "noValidate"> & {
  /** Validates and saves; it marks wrong fields with an error instead of saving. */
  readonly onSubmit: (event: SubmitEvent<HTMLFormElement>) => void;
};

/** Form that shows errors at the fields and moves focus to the first wrong one. */
export function Form({ onSubmit, ...props }: Readonly<FormProps>): JSX.Element {
  return (
    <form
      {...props}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        const form = event.currentTarget;
        // The errors must be in the DOM before the first wrong field can take focus.
        flushSync(() => {
          onSubmit(event);
        });
        form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
      }}
    />
  );
}
