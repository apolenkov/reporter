import { QueryClientProvider } from "@tanstack/react-query";
import { type JSX, type ReactNode, useState } from "react";

import { makeQueryClient } from "../shared/lib/query/query-client";

/** Render wrapper for server pages: the root layout gives them a query cache. */
export function QueryWrapper({ children }: { readonly children: ReactNode }): JSX.Element {
  const [client] = useState(makeQueryClient);
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
