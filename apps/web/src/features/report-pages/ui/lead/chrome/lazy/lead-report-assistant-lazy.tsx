"use client";

import dynamic from "next/dynamic";
import type { JSX } from "react";

const LeadReportAssistant = dynamic(
  () => import("../../../lead-report-assistant").then((module) => module.LeadReportAssistant),
  { ssr: false, loading: () => <AssistantLoadingPlaceholder /> },
);

function AssistantLoadingPlaceholder(): JSX.Element {
  return (
    <span
      aria-hidden="true"
      data-slot="skeleton"
      className="skeleton inline-block h-[var(--toolbar-control-h)] w-[var(--toolbar-control-h)] rounded-[var(--radius-pill)]"
    />
  );
}

export function LeadReportAssistantLazy({
  asMenuLine,
}: {
  readonly asMenuLine?: boolean | undefined;
}): JSX.Element {
  return <LeadReportAssistant asMenuLine={asMenuLine} />;
}
