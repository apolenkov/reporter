import type { ReactNode } from "react";

import { pageMetadata } from "../../../../shared/server/organization/page-metadata";

export const generateMetadata = pageMetadata("trends");

export default function TrendsLayout({ children }: { readonly children: ReactNode }): ReactNode {
  return children;
}
