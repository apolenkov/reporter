import { type JSX, type ReactNode, Suspense } from "react";

import { KeyboardCommandsProvider } from "../../features/keyboard-commands";
import { LazyProductFeedbackWidget } from "../../features/product-feedback";
import { OverviewInputProvider } from "../../features/report-pages/ui/lead/shell/overview-input-provider/overview-input-provider";
import { LeadReportAssistantStore } from "../../features/report-pages/ui/lead-report-assistant-store";
import { SessionProvider } from "../../shared/lib/auth/session-provider";
import { prefetchAuthMe, prefetchedAuthUserId } from "../../shared/server/query/screen-prefetch";
import { ServerQueryBoundary } from "../../shared/server/query/server-query-boundary";
import {
  dehydrateServerQueryClient,
  getServerQueryContext,
} from "../../shared/server/query/server-query-context";
import { SessionEndNotice } from "../../shared/ui/auth-runtime/session-end-notice";
import { SdlcTooltipProvider } from "../../shared/ui/feedback/sdlc-tooltip";
import { LeadReportNavBar } from "../../shared/ui/navigation/nav-links/lead-report-nav-bar";

type AppGroupLayoutProps = Readonly<{
  children: ReactNode;
}>;

export default async function AppGroupLayout({
  children,
}: AppGroupLayoutProps): Promise<JSX.Element> {
  const context = await getServerQueryContext();
  if (context) await prefetchAuthMe(context);
  const ownerUserId = context ? prefetchedAuthUserId(context) : null;
  const state = context ? dehydrateServerQueryClient(context.queryClient) : null;
  return (
    <ServerQueryBoundary state={state} ownerUserId={ownerUserId}>
      <SessionProvider>
        <SessionEndNotice />
        <OverviewInputProvider>
          <LeadReportAssistantStore>
            <KeyboardCommandsProvider>
              <div className="app-viewport">
                <LeadReportNavBar />
                <Suspense fallback={null}>
                  <LazyProductFeedbackWidget />
                </Suspense>
                <div className="operational-paper-shell flex flex-1 flex-col">
                  <SdlcTooltipProvider>{children}</SdlcTooltipProvider>
                </div>
              </div>
            </KeyboardCommandsProvider>
          </LeadReportAssistantStore>
        </OverviewInputProvider>
      </SessionProvider>
    </ServerQueryBoundary>
  );
}
