import type { JSX, ReactElement } from "react";

import type { ActionProps } from "../status-overview-inline-item-editor/status-overview-item-actions";
import { StatusOverviewItemPreview } from "../status-overview-item-metadata/status-overview-item-preview";

export function ReportItemSlot(props: ActionProps): JSX.Element {
  return (
    <div data-overview-item-slot className="min-w-0 md:flex md:h-full md:flex-1 md:flex-col">
      <StatusOverviewItemPreview {...props} />
    </div>
  );
}

export function FieldError({
  id,
  message,
}: {
  readonly id: string;
  readonly message: string | undefined;
}): ReactElement | null {
  return message === undefined ? null : (
    <span
      id={id}
      role="alert"
      className="mt-1 block text-compact font-normal text-[var(--color-destructive)]"
    >
      {message}
    </span>
  );
}
