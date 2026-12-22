import type { ReactNode } from "react";

import { pageMetadata } from "../../../../shared/server/organization/page-metadata";

// The page is a client component and cannot export its own metadata.
export const generateMetadata = pageMetadata("trends");

export default function TrendsLayout({ children }: { readonly children: ReactNode }): ReactNode {
  return children;
}
