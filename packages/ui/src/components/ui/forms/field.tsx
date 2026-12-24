"use client";

import { useUiText } from "@weeklyreport/ui/lib/ui-text";
import { cn } from "@weeklyreport/ui/lib/utils";
import * as React from "react";

interface FieldControl {
  readonly id: string;
  readonly required: boolean;
  readonly invalid: boolean;
  readonly describedBy: string | undefined;
}

const FieldContext = React.createContext<FieldControl | null>(null);

type FieldProps = Readonly<{
  label: React.ReactNode;
  children: React.ReactNode;
  /** Id of the control; generated when the caller does not need to name it. */
  id?: string | undefined;
  required?: boolean | undefined;
  /** Says "optional" beside the label; off where every field of a form is optional. */
  markOptional?: boolean | undefined;
  hint?: React.ReactNode;
  error?: string | null | undefined;
  className?: string | undefined;
}>;

function useFieldIds({ id, hint, error }: Pick<FieldProps, "id" | "hint" | "error">) {
  const generatedId = React.useId();
  const controlId = id ?? generatedId;
  const hintId = hint ? `${controlId}-hint` : undefined;
  const errorId = error ? `${controlId}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;
  return { controlId, hintId, errorId, describedBy };
}

type FieldLabelProps = Readonly<{
  controlId: string;
  required: boolean;
  markOptional: boolean;
  children: React.ReactNode;
}>;

function FieldLabel({
  controlId,
  required,
  markOptional,
  children,
}: FieldLabelProps): React.JSX.Element {
  const text = useUiText();
  return (
    <div className="text-compact text-muted-foreground">
      <label
        htmlFor={controlId}
        // The control itself reports "required", so the star is silent for screen readers.
        className={cn("font-semibold", required && "after:content-['_*'_/_'']")}
      >
        {children}
      </label>
      {markOptional && !required ? <span> ({text.optional})</span> : null}
    </div>
  );
}

type FieldGroupProps = Readonly<{
  label: React.ReactNode;
  hint?: React.ReactNode;
  children: React.ReactNode;
}>;

/** A named group of controls, such as radios, with the same label style as Field. */
export function FieldGroup({ label, hint, children }: FieldGroupProps): React.JSX.Element {
  return (
    <fieldset className="flex min-w-0 flex-col gap-1">
      <legend className="text-compact font-semibold text-muted-foreground">{label}</legend>
      {children}
      {hint ? <div className="text-compact text-muted-foreground">{hint}</div> : null}
    </fieldset>
  );
}

type FieldMessagesProps = Pick<FieldProps, "hint" | "error"> &
  Readonly<{ hintId: string | undefined; errorId: string | undefined }>;

function FieldMessages({ hint, hintId, error, errorId }: FieldMessagesProps): React.JSX.Element {
  return (
    <>
      {hint ? (
        <div id={hintId} className="text-compact text-muted-foreground">
          {hint}
        </div>
      ) : null}
      {error ? (
        <p id={errorId} role="alert" className="text-compact text-destructive">
          {error}
        </p>
      ) : null}
    </>
  );
}

/** Label, hint and error around one control; the control picks up its ids and state. */
export function Field({
  label,
  children,
  id,
  required = false,
  markOptional = false,
  hint,
  error,
  className,
}: FieldProps): React.JSX.Element {
  const { controlId, hintId, errorId, describedBy } = useFieldIds({ id, hint, error });

  return (
    <div data-slot="field" className={cn("flex min-w-0 flex-col gap-1", className)}>
      <FieldLabel controlId={controlId} required={required} markOptional={markOptional}>
        {label}
      </FieldLabel>
      <FieldContext value={{ id: controlId, required, invalid: Boolean(error), describedBy }}>
        {children}
      </FieldContext>
      <FieldMessages hint={hint} hintId={hintId} error={error} errorId={errorId} />
    </div>
  );
}

interface ControlProps {
  readonly id?: string | undefined;
  readonly required?: boolean | undefined;
  readonly "aria-invalid"?: React.AriaAttributes["aria-invalid"];
  readonly "aria-describedby"?: string | undefined;
}

/** Joins a control's own attributes with those of the Field around it. */
export function useFieldControl(props: ControlProps): ControlProps {
  const field = React.use(FieldContext);
  if (!field) return {};
  return {
    id: props.id ?? field.id,
    required: props.required ?? field.required,
    "aria-invalid": props["aria-invalid"] ?? (field.invalid || undefined),
    "aria-describedby":
      [props["aria-describedby"], field.describedBy].filter(Boolean).join(" ") || undefined,
  };
}
