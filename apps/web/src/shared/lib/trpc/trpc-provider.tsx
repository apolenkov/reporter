"use client";

import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@weeklyreport/ui/components/ui/sheet/sonner";
import { type JSX, type ReactNode, useEffect, useState } from "react";

import { useTranslations } from "../../../i18n/provider";
import { useAppTheme } from "../../../theme/provider";
import { makeQueryClient } from "../query/query-client";
import { installClientLogger } from "../telemetry/client-logger";
import { makeTRPCProxy, type TRPCProxy } from "./trpc";
import { TRPCProxyContext } from "./trpc-context";

type TRPCProviderProps = Readonly<{ children: ReactNode }>;

// Sonner defaults make error toasts sticky; cap so notifications never block the workflow.
const TOAST_DURATION_MS = 5000;

export function TRPCProvider({ children }: TRPCProviderProps): JSX.Element {
  const t = useTranslations("common");
  const theme = useAppTheme();
  const [queryClient] = useState(() => makeQueryClient());
  const [trpc] = useState<TRPCProxy>(() => makeTRPCProxy(queryClient));

  useEffect(() => {
    installClientLogger();
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <TRPCProxyContext.Provider value={trpc}>
        {children}
        <Toaster
          containerAriaLabel={t("notifications")}
          theme={theme}
          richColors
          position="top-center"
          duration={TOAST_DURATION_MS}
        />
      </TRPCProxyContext.Provider>
    </QueryClientProvider>
  );
}
