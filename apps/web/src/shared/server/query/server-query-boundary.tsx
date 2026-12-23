import type { DehydratedState } from "@tanstack/react-query";
import type { JSX, ReactNode } from "react";

import { ServerQueryHydrationBoundary } from "../../lib/query/server-hydration-boundary";

const NO_QUERIES: DehydratedState = { mutations: [], queries: [] };

// The boundary stays in the tree without queries too: a page opened as a document
// has them and the same page after a link has none, and React must keep its state.
export function ServerQueryBoundary({
  state,
  ownerUserId,
  children,
}: {
  readonly state: DehydratedState | null;
  readonly ownerUserId: string | null;
  readonly children: ReactNode;
}): JSX.Element {
  return (
    <ServerQueryHydrationBoundary state={state ?? NO_QUERIES} ownerUserId={ownerUserId}>
      {children}
    </ServerQueryHydrationBoundary>
  );
}
