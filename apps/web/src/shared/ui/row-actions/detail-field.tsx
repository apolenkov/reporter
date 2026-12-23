import type { JSX, ReactNode } from "react";

/** One raw value of a record's details, with an optional control to copy it. */
export function DetailField({
  label,
  value,
  action,
}: {
  readonly label: string;
  readonly value: string | null;
  readonly action?: ReactNode;
}): JSX.Element {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-semibold text-[var(--color-muted-foreground)]">{label}</dt>
      <dd className="mt-1 break-all font-mono text-xs text-[var(--color-foreground)]">
        {value ?? "-"}
        {action ? <div className="mt-1 font-sans">{action}</div> : null}
      </dd>
    </div>
  );
}
