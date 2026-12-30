import type { PrismaClient } from "@prisma/client";

// Record-level children and their section/project parents.
async function deleteSectionGraph(prisma: PrismaClient): Promise<void> {
  await prisma.recordComment.deleteMany({});
  await prisma.item.deleteMany({});
  await prisma.risk.deleteMany({});
  await prisma.decision.deleteMany({});
  await prisma.stageStatus.deleteMany({});
  await prisma.projectStatus.deleteMany({});
  await prisma.sectionReview.deleteMany({});
  await prisma.reopenRequest.deleteMany({});
  await prisma.reportSection.deleteMany({});
}

// Report-owned operational children must be gone before reports. Carry-over
// executions use RESTRICT FKs, so records precede executions, then reports.
async function deleteReportGraph(prisma: PrismaClient): Promise<void> {
  await prisma.reminderExecution.deleteMany({});
  await prisma.reminderRule.deleteMany({});
  await prisma.reminderPolicy.deleteMany({});
  await prisma.pdfExportJob.deleteMany({});
  await prisma.carryOverRecord.deleteMany({});
  await prisma.carryOverExecution.deleteMany({});
  await prisma.publishedSectionScope.deleteMany({});
  await prisma.publishedSearchDocument.deleteMany({});
  await prisma.reviewAcknowledgement.deleteMany({});
  await prisma.report.deleteMany({});
}

// Remaining graph edges and their parents. ProjectLead (lead FK is Restrict)
// and ReportObjectLink (both endpoints) must precede their users and projects.
async function deleteCatalogAndAccounts(prisma: PrismaClient): Promise<void> {
  await prisma.stageAssignment.deleteMany({});
  await prisma.viewerGroupAccess.deleteMany({});
  await prisma.projectLead.deleteMany({});
  await prisma.reportObjectLink.deleteMany({});
  await prisma.project.deleteMany({});
  await prisma.stage.deleteMany({});
  await prisma.userActionLog.deleteMany({});
  await prisma.agentationThreadMessage.deleteMany({});
  await prisma.agentationEvent.deleteMany({});
  await prisma.agentationAnnotation.deleteMany({});
  await prisma.agentationSession.deleteMany({});
  await prisma.productFeedback.deleteMany({});
  await prisma.user.deleteMany({});
  await prisma.reportingGroup.deleteMany({});
  // Singleton configuration is seed-owned too; deleting it makes every
  // profile deterministic before its scaffold recreates the defaults.
  await prisma.appSettings.deleteMany({});
  await prisma.organization.deleteMany({});
}

/**
 * Remove the complete seed graph in child-first order.
 *
 * This is the single owner for destructive seed cleanup.  Profiles must not
 * grow their own partial delete lists: a populated simple database and a
 * minimal/demo database have the same relational graph, including the review
 * and published-read-model tables.
 */
export async function wipeSeedData(prisma: PrismaClient): Promise<void> {
  await deleteSectionGraph(prisma);
  await deleteReportGraph(prisma);
  await deleteCatalogAndAccounts(prisma);
  // Clear derived data after the last source trigger. Provider tests cascade.
  await prisma.semanticEmbedding.deleteMany({});
  await prisma.semanticSourceState.deleteMany({});
  await prisma.aiFeaturePromptControl.deleteMany({});
  await prisma.aiPromptBundleRevision.deleteMany({});
  await prisma.aiProviderControl.deleteMany({});
  await prisma.aiProviderConfiguration.deleteMany({});
}
