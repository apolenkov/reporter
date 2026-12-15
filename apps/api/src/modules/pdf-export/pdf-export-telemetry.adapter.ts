import type { ClsService } from "nestjs-cls";

import {
  captureJobTraceContext,
  resolveCorrelationId,
} from "../../infrastructure/bullmq/terminal-job-removal/worker-observability.js";
import { weeklyreportPdfExportRequestsTotal } from "../../infrastructure/metrics/metrics.registry.js";
import type { PdfExportJobContext, PdfExportTelemetry } from "./pdf-export/pdf-export.ports.js";

export class PdfExportInfrastructureTelemetry implements PdfExportTelemetry {
  constructor(private readonly cls: ClsService | null) {}

  readonly captureJobContext = (): PdfExportJobContext => {
    return captureJobTraceContext(resolveCorrelationId(this.cls));
  };

  readonly recordRequest = (role: string): void => {
    weeklyreportPdfExportRequestsTotal.inc({ role });
  };
}
