// Test-only seam for infrastructure adapters and fabricated rows composed by
// neighboring integration/repository tests.
export { ReportSectionsPrismaRepository } from "../infrastructure/report-sections/report-sections.prisma-repository.js";
export { applySaveSection } from "../infrastructure/retained-incomplete-records/save-section.transaction.js";
export {
  baseRow,
  fullDecision,
  fullProjectStatus,
  OWNED_PROJECT,
} from "../infrastructure/tests/report-sections-prisma-harness.js";
