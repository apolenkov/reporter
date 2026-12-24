"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";

import type { SessionUser } from "../../../../../../shared/lib/auth/session-provider";
import { useTRPC } from "../../../../../../shared/lib/trpc/trpc-context";

interface UseLeadFormForeignContentPurgeInput {
  readonly isEveryone: boolean;
  readonly visibilityHydrated: boolean;
  readonly targetReportId: string | null;
  readonly currentUserId: string | null;
  readonly sessionRole: SessionUser["role"] | null;
}

function belongsToAnotherViewer(
  scope: unknown,
  trusted: { readonly userId: string; readonly role: SessionUser["role"] },
): boolean {
  if (typeof scope !== "object" || scope === null || !("clientViewer" in scope)) return true;
  const viewer = scope.clientViewer;
  return (
    typeof viewer !== "object" ||
    viewer === null ||
    !("userId" in viewer) ||
    !("role" in viewer) ||
    viewer.userId !== trusted.userId ||
    viewer.role !== trusted.role
  );
}

export function useLeadFormForeignContentPurge({
  isEveryone,
  visibilityHydrated,
  targetReportId,
  currentUserId,
  sessionRole,
}: UseLeadFormForeignContentPurgeInput): void {
  const trpc = useTRPC();
  const qc = useQueryClient();

  // Mine/unhydrated removes the procedure prefix across reports. Everyone may
  // retain other report variants only while they belong to this trusted viewer.
  useEffect(() => {
    const queryKey = trpc.leadForm.crossAuthorContent.queryKey();
    if (!isEveryone || !visibilityHydrated || !currentUserId || !sessionRole) {
      qc.removeQueries({ queryKey });
      return;
    }
    const viewer = { userId: currentUserId, role: sessionRole };
    qc.removeQueries({
      queryKey,
      predicate: (query) => belongsToAnotherViewer(query.queryKey[1], viewer),
    });
  }, [isEveryone, visibilityHydrated, targetReportId, currentUserId, sessionRole, qc, trpc]);
}
