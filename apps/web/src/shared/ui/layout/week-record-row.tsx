import type { JSX, ReactNode } from "react";

interface WeekRecordRowProps {
  readonly children: ReactNode;
  readonly status?: ReactNode;
  readonly actions: ReactNode;
}

/** Size the row by its own lane. The title and notes precede the controls even on a phone. */
export function WeekRecordRow({ children, status, actions }: WeekRecordRowProps): JSX.Element {
  return (
    <div className="week-record-row @container/record w-full min-w-0">
      <div className="grid min-w-0 items-start gap-2 @xl/record:grid-cols-[minmax(0,1fr)_auto]">
        <div className="week-record-copy grid min-w-0 gap-2 wrap-anywhere">{children}</div>
        <div className="week-record-actions flex min-w-0 flex-wrap items-center justify-end gap-2 empty:hidden @xl/record:max-w-80">
          {status}
          {actions}
        </div>
      </div>
    </div>
  );
}
