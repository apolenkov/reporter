"use client";

import { type JSX, useContext } from "react";

import { PageStaleContext } from "./page-stale";
import { StaleDataNotice } from "./stale-data-notice";

/** One part was not refreshed: says so beside it, or nothing under the page's notice. */
export function QuietStaleLine({
  stale,
  onRetry,
}: {
  readonly stale: { readonly updatedAt: number; readonly retrying: boolean } | undefined;
  readonly onRetry: () => void;
}): JSX.Element | null {
  const quiet = useContext(PageStaleContext);
  if (quiet || !stale) return null;
  return (
    <div className="pb-2">
      <StaleDataNotice compact {...stale} onRetry={onRetry} />
    </div>
  );
}
