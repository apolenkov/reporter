"use client";

import { useQuery } from "@tanstack/react-query";
import type { JSX } from "react";

import { useHydratedClient } from "../../../hooks/browser/use-hydrated-client";
import { useSession } from "../../../lib/auth/session-provider";
import { useTRPC } from "../../../lib/trpc/trpc-context";
import { NavBar } from "../nav-bar";
import { leadReportNoticeFromSection } from "../nav-bar-model";

// The only existing read that carries the lead's section verdicts. It is
// shared with the lead pages, refreshes on review invalidation, and is never
// requested for other roles.
export function LeadReportNavBar(): JSX.Element {
  const trpc = useTRPC();
  const { user } = useSession();
  const hydrated = useHydratedClient();
  const isLead = hydrated && user?.role === "lead";
  const activeQuery = useQuery({
    ...trpc.reports.getActive.queryOptions(),
    enabled: isLead,
    staleTime: 30_000,
  });
  const notice = isLead ? leadReportNoticeFromSection(activeQuery.data) : null;
  return <NavBar leadReportNotice={notice} />;
}
