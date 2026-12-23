"use client";

import { useQuery } from "@tanstack/react-query";
import type { Role } from "@weeklyreport/shared";

import { useTRPC } from "../../../shared/lib/trpc/trpc-context";

interface MissingReads {
  readonly role: Role;
  readonly reportId: string | null;
  readonly missingWeeks: boolean;
  readonly missingReport: boolean;
}

const HELD = { staleTime: Number.POSITIVE_INFINITY };

export type QuickJumpReadState = "ready" | "loading" | "failed";

interface Read {
  readonly isPending: boolean;
  readonly isError: boolean;
  readonly fetchStatus: "fetching" | "paused" | "idle";
}

// A disabled query is pending and idle, so it counts as neither.
function readState(reads: readonly Read[]): QuickJumpReadState {
  if (reads.some((read) => read.isPending && read.fetchStatus !== "idle")) return "loading";
  return reads.some((read) => read.isError) ? "failed" : "ready";
}

function useLeadReads({ role, missingWeeks }: MissingReads): readonly Read[] {
  const trpc = useTRPC();
  const enabled = role === "lead";
  const active = useQuery({ ...trpc.reports.getActive.queryOptions(), ...HELD, enabled });
  const history = useQuery({
    ...trpc.reports.myHistory.queryOptions({ limit: 50 }),
    ...HELD,
    enabled: enabled && missingWeeks,
  });
  return [active, history];
}

function useLeadershipReads(missing: MissingReads): readonly Read[] {
  const { role, reportId, missingWeeks, missingReport } = missing;
  const trpc = useTRPC();
  const enabled = role !== "lead";
  const history = useQuery({
    ...trpc.reports.compiledHistory.queryOptions({ includeArchive: false }),
    ...HELD,
    enabled: enabled && missingWeeks,
  });
  const report = useQuery({
    ...trpc.weeklyReport.get.queryOptions(reportId === null ? {} : { reportId }),
    ...HELD,
    enabled: enabled && missingReport,
  });
  return [history, report];
}

// Runs only while the palette is open. Data the screen already holds is never
// asked for again; the server scopes every read to the role.
export function useQuickJumpReads(missing: MissingReads): QuickJumpReadState {
  const lead = useLeadReads(missing);
  const leadership = useLeadershipReads(missing);
  return readState([...lead, ...leadership]);
}
