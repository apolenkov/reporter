"use client";

import { useEffect, useEffectEvent, useRef } from "react";
import { toast } from "sonner";

import { useAppLocale } from "../../../i18n/provider";
import type { ClientErrorContext } from "../../lib/errors/client-error-reporting";
import { formatClientErrorMessage, logClientError } from "../../lib/errors/client-error-reporting";

interface QueryErrorState {
  isError: boolean;
  isSuccess: boolean;
  error: unknown;
}

interface UseQueryErrorHandlerOpts {
  event: string;
  component: string;
  procedure: string;
  // Read via ref so context changes during a persistent error do not re-fire.
  context?: ClientErrorContext;
  // When set, toast; omit for log-only (slides policy).
  toastPrefix?: string;
}

// Single seam for query load failures: log always; toast only when toastPrefix is set.
// opts is read through an effect event so context value changes do not re-fire the effect.
export function useQueryErrorHandler(query: QueryErrorState, opts: UseQueryErrorHandlerOpts): void {
  const locale = useAppLocale();
  const readOpts = useEffectEvent(() => opts);
  const toasted = useRef(false);

  useEffect(() => {
    if (query.isSuccess) {
      toasted.current = false;
      return;
    }
    if (!query.isError) return;

    const { event, component, procedure, context, toastPrefix } = readOpts();

    logClientError(event, query.error, { component, procedure, ...context });

    if (toastPrefix !== undefined && !toasted.current) {
      toasted.current = true;
      toast.error(formatClientErrorMessage(toastPrefix, query.error, locale));
    }
  }, [query.isError, query.isSuccess, query.error, locale]); // opts via effect event — intentionally excluded from deps
}
