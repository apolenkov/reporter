"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";

import { getScalarSearchParam } from "../../lib/navigation/scalar-search-param";

// The report controls drop the one-shot `source` marker from the URL, so the
// origin is kept until the reader leaves that report. The caller has to stay
// mounted across those URL changes.
export function useOpenedFromStatus(pathname: string): boolean {
  const marked = getScalarSearchParam(useSearchParams(), "source") === "status";
  const [statusPathname, setStatusPathname] = useState<string | null>(null);
  const nextPathname = marked || statusPathname === pathname ? pathname : null;
  if (nextPathname !== statusPathname) setStatusPathname(nextPathname);
  return nextPathname !== null;
}
