"use client";

import { type RefObject, useCallback, useLayoutEffect, useRef, useState } from "react";

import type { AppLocale } from "../../../../../i18n/config";
import { useTranslations } from "../../../../../i18n/provider";
import {
  blockedReasonOf,
  commandError,
  type OutcomeCoordinatorArgs,
  type OutcomeScope,
  resultMatchesScope,
} from "../lead-form-outcome-coordinator-helpers";
import type { LeadFormOutcomeResult } from "../lead-form-write-port/lead-form-write-port";

interface ActiveCommand {
  readonly token: symbol;
  readonly scopeKey: string;
}

interface CommandSlot {
  readonly activeRef: RefObject<ActiveCommand | null>;
  readonly pending: string | null;
  readonly activate: (command: ActiveCommand) => void;
  readonly release: (token: symbol, commandScope: OutcomeScope) => void;
  readonly forget: () => void;
  readonly dropForeign: (scopeKey: string | null) => void;
}

type LiveScopeRef = RefObject<OutcomeScope | null>;
type AcquireCommand = (commandScope: OutcomeScope) => symbol;
type AdoptIfCurrent = (
  result: LeadFormOutcomeResult,
  commandScope: OutcomeScope,
  token: symbol,
) => void;

// The single active command and its only writers. Every writer is stable.
function useCommandSlot(): CommandSlot {
  const activeRef = useRef<ActiveCommand | null>(null);
  const [pending, setPendingScope] = useState<string | null>(null);
  const activate = useCallback((command: ActiveCommand) => {
    activeRef.current = command;
    setPendingScope(command.scopeKey);
  }, []);
  const release = useCallback((token: symbol, commandScope: OutcomeScope) => {
    if (activeRef.current?.token !== token) return;
    activeRef.current = null;
    setPendingScope((current) => (current === commandScope.key ? null : current));
  }, []);
  const forget = useCallback(() => {
    activeRef.current = null;
  }, []);
  const dropForeign = useCallback((scopeKey: string | null) => {
    if (activeRef.current !== null && activeRef.current.scopeKey !== scopeKey) {
      activeRef.current = null;
      setPendingScope(null);
    }
  }, []);
  return { activeRef, pending, activate, release, forget, dropForeign };
}

// Layout effects run at commit, so a reply settling before passive effects
// already sees the committed scope (lead-form-draft-orchestration spec).
function useLiveScope(
  scope: OutcomeScope | null,
  { forget, dropForeign }: CommandSlot,
): LiveScopeRef {
  const liveScopeRef = useRef<OutcomeScope | null>(scope);
  useLayoutEffect(
    () => () => {
      liveScopeRef.current = null;
      forget();
    },
    [forget],
  );

  useLayoutEffect(() => {
    liveScopeRef.current = scope;
    dropForeign(scope?.key ?? null);
  }, [scope, dropForeign]);
  return liveScopeRef;
}

function useAcquireCommand(
  args: OutcomeCoordinatorArgs,
  { activeRef, activate }: CommandSlot,
  locale: AppLocale,
): AcquireCommand {
  const t = useTranslations("leadShell");
  return useCallback(
    (commandScope: OutcomeScope): symbol => {
      const active = activeRef.current;
      if (active?.scopeKey === commandScope.key) {
        throw commandError(t("outcomes.waitForOutcome"));
      }
      const target = { scope: commandScope, locallyPending: false };
      const reason = blockedReasonOf(args, target, locale);
      if (reason !== null) throw commandError(reason);

      const token = Symbol("lead-form-outcome-command");
      activate({ token, scopeKey: commandScope.key });
      return token;
    },
    [args, locale, t, activeRef, activate],
  );
}

function useAdoptIfCurrent(
  args: OutcomeCoordinatorArgs,
  { activeRef }: CommandSlot,
  liveScopeRef: LiveScopeRef,
): AdoptIfCurrent {
  return useCallback(
    (result: LeadFormOutcomeResult, commandScope: OutcomeScope, token: symbol) => {
      if (
        activeRef.current?.token !== token ||
        liveScopeRef.current?.key !== commandScope.key ||
        !resultMatchesScope(result, commandScope)
      ) {
        return;
      }
      const { reportSectionId, version } = result.section;
      if (!args.acceptVersion(reportSectionId, version)) return;
      args.adoptServerSection(result.section);
    },
    [args, activeRef, liveScopeRef],
  );
}

interface OutcomeGate {
  readonly acquire: AcquireCommand;
  readonly release: CommandSlot["release"];
  readonly adoptIfCurrent: AdoptIfCurrent;
  readonly isActiveIn: (scopeKey: string) => boolean;
  readonly locallyPending: boolean;
}

// Single-flight gate: at most one active command per scope, adopted only while
// that command and its scope are still current.
export function useOutcomeGate(
  args: OutcomeCoordinatorArgs,
  scope: OutcomeScope | null,
  locale: AppLocale,
): OutcomeGate {
  const slot = useCommandSlot();
  const liveScopeRef = useLiveScope(scope, slot);
  const acquire = useAcquireCommand(args, slot, locale);
  const adoptIfCurrent = useAdoptIfCurrent(args, slot, liveScopeRef);
  const { activeRef, pending, release } = slot;
  const isActiveIn = useCallback(
    (scopeKey: string) => activeRef.current?.scopeKey === scopeKey,
    [activeRef],
  );

  return {
    acquire,
    release,
    adoptIfCurrent,
    isActiveIn,
    locallyPending: pending !== null && scope?.key === pending,
  };
}
