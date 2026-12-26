import type { ReactNode } from "react";
import type { JSX } from "react";

import { WeekActionScope } from "../week-page/header/lead-week-actions";

export function LeadCompletionLayout({ children }: { readonly children: ReactNode }): JSX.Element {
  return (
    <div className="lead-completion-layout" data-testid="lead-completion-layout">
      <div className="lead-completion-scrollport" data-testid="lead-completion-scrollport">
        <WeekActionScope>{children}</WeekActionScope>
      </div>
    </div>
  );
}
