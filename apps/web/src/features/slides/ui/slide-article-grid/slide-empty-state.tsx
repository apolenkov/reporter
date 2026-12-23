import { EmptyState } from "@weeklyreport/ui/components/ui/data/states";
import type { JSX } from "react"; // Shared empty-slide placeholder; no deck surface may re-inline its own.

export function SlideEmptyState({
  title,
  message,
}: {
  readonly title: string;
  readonly message: string;
}): JSX.Element {
  return <EmptyState className="py-16" title={title} description={message} />;
}
