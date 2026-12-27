"use client";

import { useQueries } from "@tanstack/react-query";
import type { JSX } from "react";

import { useHydratedClient } from "../../../hooks/browser/use-hydrated-client";
import { useSession } from "../../../lib/auth/session-provider";
import { useTRPC } from "../../../lib/trpc/trpc-context";
import { NavBar } from "../nav-bar/nav-bar";
import { leadReportNoticeFromSection } from "../nav-bar/nav-bar-model";

// The only existing read that carries the lead's section verdicts. It is
// shared with the lead pages, refreshes on review invalidation, and is never
// requested for other roles.
export function LeadReportNavBar(): JSX.Element {
  const trpc = useTRPC();
  const { user } = useSession();
  const hydrated = useHydratedClient();
  const isLead = hydrated && user?.role === "lead";
  // No query before hydration: a disabled one would still take the place of the answer
  // the page brings from the server, and the report header would wait for the browser.
  const readers = isLead ? [user] : [];
  const [activeQuery] = useQueries({
    queries: readers.map(() => ({ ...trpc.reports.getActive.queryOptions(), staleTime: 30_000 })),
  });
  const notice = leadReportNoticeFromSection(activeQuery?.data);
  return <NavBar leadReportNotice={notice} />;
}
