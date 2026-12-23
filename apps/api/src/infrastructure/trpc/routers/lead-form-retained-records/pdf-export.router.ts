import { appLocaleSchema, DEFAULT_LOCALE } from "@weeklyreport/shared";
import { z } from "zod";

import type { PdfExportService } from "../../../../modules/pdf-export/index.js";
import { withDomainErrorMapping } from "../../trpc/trpc.error-mapper.js";
import {
  captureMutationAuditInputMiddleware,
  leadershipProcedure,
  router,
  type TrpcMutationProcedure,
  type TrpcQueryProcedure,
  type TrpcRouterOf,
} from "../../trpc/trpc.middleware.js";

interface PdfExportRouterDeps {
  pdfExportService: PdfExportService;
}

const pdfExportRequestInputSchema = z.object({
  reportId: z.uuid(),
  locale: appLocaleSchema.default(DEFAULT_LOCALE),
});
const pdfExportStatusInputSchema = z.object({ jobId: z.uuid() });
const pdfExportRenderInputSchema = z.object({ jobId: z.uuid(), reportId: z.uuid() });

interface PdfExportRouterRecordFields {
  request: TrpcMutationProcedure<
    z.input<typeof pdfExportRequestInputSchema>,
    Awaited<ReturnType<PdfExportService["requestPdfExport"]>>
  >;
  status: TrpcQueryProcedure<
    z.input<typeof pdfExportStatusInputSchema>,
    Awaited<ReturnType<PdfExportService["getPdfExportStatus"]>>
  >;
  render: TrpcQueryProcedure<
    z.input<typeof pdfExportRenderInputSchema>,
    Awaited<ReturnType<PdfExportService["getPdfExportRender"]>>
  >;
}

export type PdfExportRouterRecord = {
  [TKey in keyof PdfExportRouterRecordFields]: PdfExportRouterRecordFields[TKey];
};

type PdfExportRouter = TrpcRouterOf<PdfExportRouterRecord>;

// Lead is the data subject, not an exporter — leadershipProcedure only.
// PDF render is requester-scoped: worker token carries their userId so the
// print page matches their in-app view (full vs group slice).
function requestPdfExportProcedure(deps: PdfExportRouterDeps) {
  return leadershipProcedure
    .input(pdfExportRequestInputSchema)
    .use(captureMutationAuditInputMiddleware)
    .mutation(({ input, ctx }) =>
      withDomainErrorMapping(() =>
        deps.pdfExportService.requestPdfExport(input.reportId, ctx.session, {
          requestedByRole: ctx.session.role,
          locale: input.locale,
        }),
      ),
    );
}

export function createPdfExportRouter(deps: PdfExportRouterDeps): PdfExportRouter {
  return router({
    request: requestPdfExportProcedure(deps),

    status: leadershipProcedure
      .input(pdfExportStatusInputSchema)
      .query(({ input, ctx }) =>
        withDomainErrorMapping(() =>
          deps.pdfExportService.getPdfExportStatus(input.jobId, ctx.session.userId),
        ),
      ),

    render: leadershipProcedure
      .input(pdfExportRenderInputSchema)
      .query(({ input, ctx }) =>
        withDomainErrorMapping(() =>
          deps.pdfExportService.getPdfExportRender(input.jobId, ctx.session.userId, input.reportId),
        ),
      ),
  });
}
