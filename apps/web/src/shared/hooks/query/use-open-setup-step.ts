"use client";

import { useQuery } from "@tanstack/react-query";
import { createContext } from "react";

import { useTRPC } from "../../lib/trpc/trpc-context";
import { openSetupStep, type SetupStep } from "../../model/setup-steps";

/**
 * The open step of the first launch, as the Admin page has loaded it: undefined once
 * every step is done, null while the page does not have the data.
 */
export const OpenSetupStepContext = createContext<SetupStep | null | undefined>(undefined);

/**
 * Reads the open step outside the Admin page. Only an Admin may call it.
 * While the data is loading or has failed the step is unknown, not "all done".
 */
export function useOpenSetupStep(): {
  readonly isUnknown: boolean;
  readonly step: SetupStep | undefined;
  /** Present only after the load has failed and left no data. */
  readonly retry?: (() => void) | undefined;
} {
  const trpc = useTRPC();
  const { data, isError, refetch } = useQuery(trpc.admin.snapshot.queryOptions());
  return {
    isUnknown: data === undefined,
    step: data ? openSetupStep(data) : undefined,
    retry: data === undefined && isError ? () => void refetch() : undefined,
  };
}
