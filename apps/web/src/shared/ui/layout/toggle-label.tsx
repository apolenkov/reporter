import type { JSX } from "react";

interface ToggleLabelProps {
  readonly active: boolean;
  readonly on: string;
  readonly off: string;
}

/** The alternate caption sizes the same grid cell without entering the accessible name. */
export function ToggleLabel({ active, on, off }: ToggleLabelProps): JSX.Element {
  return (
    <span className="inline-grid min-w-0 items-center text-center wrap-anywhere">
      <span className="col-start-1 row-start-1">{active ? on : off}</span>
      <span
        aria-hidden="true"
        data-label={active ? off : on}
        className="invisible col-start-1 row-start-1 after:content-[attr(data-label)]"
      />
    </span>
  );
}
