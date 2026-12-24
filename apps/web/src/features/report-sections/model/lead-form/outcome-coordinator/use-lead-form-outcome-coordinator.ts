"use client";

import type { ReportSectionReadModel } from "@weeklyreport/shared";
import { useCallback, useEffect, useMemo, useRef } from "react";

import type { AppLocale } from "../../../../../i18n/config";
import { useAppLocale, useTranslations } from "../../../../../i18n/provider";
import {
  blockedReasonOf,
  commandError,
  type OutcomeCommandContext,
  type OutcomeCoordinatorArgs,
  type OutcomeScope,
  outcomeScopeOf,
  portOutcomePending,
  type PreparedOutcomeCommand,
} from "../lead-form-outcome-coordinator-helpers";
import type { LeadFormOutcomeResult } from "../lead-form-write-port/lead-form-write-port";
import {
  type ExecuteOutcome,
  type OutcomeCommands,
  useOutcomeCommands,
} from "./use-outcome-commands";
import { useOutcomeGate } from "./use-outcome-gate";

export interface LeadFormOutcomeActions extends OutcomeCommands {
  readonly pending: boolean;
  readonly canExecute: boolean;
  readonly blockedReason: string | null;
}

// The prepared-request registry is dropped whenever the command scope moves.
function usePreparedRegistry(scope: OutcomeScope | null) {
  const preparedScopeRef = useRef<string | null>(scope?.key ?? null);
  const preparedRef = useRef<Map<string, PreparedOutcomeCommand>>(new Map());

  useEffect(() => {
    const nextScopeKey = scope?.key ?? null;
    if (preparedScopeRef.current !== nextScopeKey) {
      preparedScopeRef.current = nextScopeKey;
      preparedRef.current.clear();
    }
  }, [scope]);

  return useCallback((commandScope: OutcomeScope) => {
    if (preparedScopeRef.current !== commandScope.key) {
      preparedScopeRef.current = commandScope.key;
      preparedRef.current.clear();
    }
    return preparedRef.current;
  }, []);
}

type CommandGate = Pick<
  ReturnType<typeof useOutcomeGate>,
  "acquire" | "release" | "adoptIfCurrent"
>;

interface ExecutorContext {
  readonly scope: OutcomeScope | null;
  readonly gate: ReturnType<typeof useOutcomeGate>;
  readonly locale: AppLocale;
}

interface CommandRun {
  readonly args: OutcomeCoordinatorArgs;
  readonly scope: OutcomeScope;
  readonly draftSection: ReportSectionReadModel;
  readonly registry: () => Map<string, PreparedOutcomeCommand>;
  readonly gate: CommandGate;
  readonly locale: AppLocale;
}

async function runCommand<Prepared>(
  { args, scope, draftSection, registry, gate, locale }: CommandRun,
  prepare: (
    registry: Map<string, PreparedOutcomeCommand>,
    context: OutcomeCommandContext,
  ) => Prepared,
  send: (prepared: Prepared) => Promise<LeadFormOutcomeResult>,
): Promise<LeadFormOutcomeResult> {
  const token = gate.acquire(scope);
  try {
    const context = { scope, draftSection, version: args.version, locale };
    const prepared = prepare(registry(), context);
    const result = await send(prepared);
    gate.adoptIfCurrent(result, scope, token);
    return result;
  } finally {
    gate.release(token, scope);
  }
}

function useOutcomeExecutor(
  args: OutcomeCoordinatorArgs,
  { scope, gate, locale }: ExecutorContext,
): ExecuteOutcome {
  const t = useTranslations("leadShell");
  const prepareRegistry = usePreparedRegistry(scope);
  const { acquire, release, adoptIfCurrent } = gate;
  return useCallback<ExecuteOutcome>(
    async (prepare, send) => {
      if (scope === null || args.draftSection === null) {
        throw commandError(t("outcomes.sectionUnavailable"));
      }
      const run = {
        args,
        scope,
        draftSection: args.draftSection,
        registry: () => prepareRegistry(scope),
        gate: { acquire, release, adoptIfCurrent },
        locale,
      };
      return runCommand(run, prepare, send);
    },
    [acquire, adoptIfCurrent, args, locale, prepareRegistry, release, scope, t],
  );
}

function useScopeLock(
  scope: OutcomeScope | null,
  { isActiveIn }: ReturnType<typeof useOutcomeGate>,
  writePort: OutcomeCoordinatorArgs["writePort"],
): () => boolean {
  return useCallback(
    () => scope !== null && (isActiveIn(scope.key) || portOutcomePending(writePort)),
    [writePort, isActiveIn, scope],
  );
}

// Coordinates explicit lineage commands with the ordinary draft writer. A
// command is accepted only from a clean saved baseline, and its first prepared
// request is retained by commandId so an idempotent retry keeps the original
// physical source id even if a later read remints that occurrence.
export function useLeadFormOutcomeCoordinator(
  args: OutcomeCoordinatorArgs,
): LeadFormOutcomeActions & { readonly isLocked: () => boolean } {
  const locale = useAppLocale();
  const scope = useMemo(
    () => outcomeScopeOf(args.generation, args.sectionId, args.draftSection),
    [args.draftSection, args.generation, args.sectionId],
  );
  const gate = useOutcomeGate(args, scope, locale);
  const { locallyPending } = gate;
  const execute = useOutcomeExecutor(args, { scope, gate, locale });
  const blockedReason = blockedReasonOf(args, { scope, locallyPending }, locale);
  const { resolve, restore, promote } = useOutcomeCommands(args.writePort, execute);

  const isLocked = useScopeLock(scope, gate, args.writePort);

  return useMemo(
    () => ({
      pending: locallyPending || portOutcomePending(args.writePort),
      canExecute: blockedReason === null,
      blockedReason,
      resolve,
      restore,
      promote,
      isLocked,
    }),
    [args.writePort, blockedReason, isLocked, locallyPending, promote, resolve, restore],
  );
}
