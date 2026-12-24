import { useQuery } from "@tanstack/react-query";
import { createContext } from "react";

import { useTRPC } from "../../lib/trpc/trpc-context";
import { openSetupStep, type SetupStep } from "../../model/setup-steps";

/** The open step of the first launch, as the Admin page has loaded it. */
export const OpenSetupStepContext = createContext<SetupStep | undefined>(undefined);

/** Reads the open step outside the Admin page. Only an Admin may call it. */
export function useOpenSetupStep(): {
  readonly isPending: boolean;
  readonly step: SetupStep | undefined;
} {
  const trpc = useTRPC();
  const { data, isPending } = useQuery(trpc.admin.snapshot.queryOptions());
  return { isPending, step: data ? openSetupStep(data) : undefined };
}
