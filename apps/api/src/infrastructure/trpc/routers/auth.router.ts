import type { UserSession } from "@weeklyreport/shared";

import {
  publicProcedure,
  router,
  type TrpcQueryProcedure,
  type TrpcRouterOf,
} from "../trpc/trpc.middleware.js";

interface AuthPrintGate {
  session: UserSession | null;
  isPdfExport: boolean;
  pdfReportId: string | null;
  pdfJobId: string | null;
}

interface AuthRouterRecordFields {
  me: TrpcQueryProcedure<void, UserSession | null>;
  printGate: TrpcQueryProcedure<void, AuthPrintGate>;
}

export type AuthRouterRecord = {
  [TKey in keyof AuthRouterRecordFields]: AuthRouterRecordFields[TKey];
};

type AuthRouter = TrpcRouterOf<AuthRouterRecord>;

export function createAuthRouter(): AuthRouter {
  return router({
    me: publicProcedure.query(({ ctx }) => {
      // Null (not throw) so "loaded, no session" ≠ "still loading" and the
      // 401 interceptor does not redirect on every load.
      return ctx.session;
    }),
    // requestedBy PDF session matches the human's; only isPdfExport +
    // pdfReportId discriminate. publicProcedure so the worker token reaches it.
    printGate: publicProcedure.query(({ ctx }) => {
      return {
        session: ctx.session,
        isPdfExport: ctx.isPdfExport,
        pdfReportId: ctx.pdfReportId,
        pdfJobId: ctx.pdfJobId ?? null,
      };
    }),
  });
}
