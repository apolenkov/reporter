"use client";

import { useCallback } from "react";

import {
  type OutcomeCommandContext,
  type PreparedOutcomeCommand,
  preparePromoteCommand,
  prepareResolveCommand,
  prepareRestoreCommand,
  type PromotePlanCommandInput,
  type ResolvePlanCommandInput,
  type RestorePlanCommandInput,
} from "../lead-form-outcome-coordinator-helpers";
import type {
  LeadFormOutcomeResult,
  LeadFormWritePort,
} from "../lead-form-write-port/lead-form-write-port";

export type ExecuteOutcome = <Prepared>(
  prepare: (
    registry: Map<string, PreparedOutcomeCommand>,
    context: OutcomeCommandContext,
  ) => Prepared,
  send: (prepared: Prepared) => Promise<LeadFormOutcomeResult>,
) => Promise<LeadFormOutcomeResult>;

export interface OutcomeCommands {
  readonly resolve: (
    input: ResolvePlanCommandInput,
    sourceStableId: string | null,
  ) => Promise<LeadFormOutcomeResult>;
  readonly restore: (
    input: RestorePlanCommandInput,
    stableId: string,
  ) => Promise<LeadFormOutcomeResult>;
  readonly promote: (
    input: PromotePlanCommandInput,
    stableId: string,
  ) => Promise<LeadFormOutcomeResult>;
}

function useResolveOutcome(
  writePort: LeadFormWritePort,
  execute: ExecuteOutcome,
): OutcomeCommands["resolve"] {
  return useCallback<OutcomeCommands["resolve"]>(
    (input, sourceStableId) =>
      execute(
        (registry, context) => prepareResolveCommand(registry, { input, sourceStableId }, context),
        (prepared) => writePort.resolvePlan(prepared),
      ),
    [writePort, execute],
  );
}

function useRestoreOutcome(
  writePort: LeadFormWritePort,
  execute: ExecuteOutcome,
): OutcomeCommands["restore"] {
  return useCallback<OutcomeCommands["restore"]>(
    (input, stableId) =>
      execute(
        (registry, context) => prepareRestoreCommand(registry, { input, stableId }, context),
        (prepared) => writePort.restorePlan(prepared),
      ),
    [writePort, execute],
  );
}

// MOVE-NEXT-CURRENT: the recorded commitment is promoted through the same
// command registry, so an idempotent retry keeps its original physical id.
function usePromoteOutcome(
  writePort: LeadFormWritePort,
  execute: ExecuteOutcome,
): OutcomeCommands["promote"] {
  return useCallback<OutcomeCommands["promote"]>(
    (input, stableId) =>
      execute(
        (registry, context) => preparePromoteCommand(registry, { input, stableId }, context),
        (prepared) => writePort.promotePlan(prepared),
      ),
    [writePort, execute],
  );
}

export function useOutcomeCommands(
  writePort: LeadFormWritePort,
  execute: ExecuteOutcome,
): OutcomeCommands {
  const resolve = useResolveOutcome(writePort, execute);
  const restore = useRestoreOutcome(writePort, execute);
  const promote = usePromoteOutcome(writePort, execute);
  return { resolve, restore, promote };
}
