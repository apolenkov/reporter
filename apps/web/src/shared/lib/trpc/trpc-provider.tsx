"use client";

import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@weeklyreport/ui/components/ui/sheet/sonner";
import { type JSX, type ReactNode, useEffect, useState } from "react";

import { makeQueryClient } from "../query/query-client";
import { installClientLogger } from "../telemetry/client-logger";
import { makeTRPCProxy, type TRPCProxy } from "./trpc";
import { TRPCProxyContext } from "./trpc-context";

type TRPCProviderProps = Readonly<{ children: ReactNode }>;

// Sonner defaults make error toasts sticky; cap so notifications never block the workflow.
const TOAST_DURATION_MS = 5000;

export function TRPCProvider({ children }: TRPCProviderProps): JSX.Element {
  const [queryClient] = useState(() => makeQueryClient());
  const [trpc] = useState<TRPCProxy>(() => makeTRPCProxy(queryClient));

  useEffect(() => {
    installClientLogger();
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <TRPCProxyContext.Provider value={trpc}>
        {children}
        {/* top-center anchor; no closeButton — richColors already shows a status icon. */}
        <Toaster richColors position="top-center" duration={TOAST_DURATION_MS} />
      </TRPCProxyContext.Provider>
    </QueryClientProvider>
  );
}
