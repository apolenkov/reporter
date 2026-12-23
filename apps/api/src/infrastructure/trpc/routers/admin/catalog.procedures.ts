import {
  adminProjectSaveInputSchema,
  groupProductEdgeInputSchema,
  reportingGroupSaveInputSchema,
} from "@weeklyreport/shared";
import { z } from "zod";

import type { ProjectAdminService } from "../../../../modules/admin/index.js";
import { withDomainErrorMapping } from "../../trpc/trpc.error-mapper.js";
import {
  adminProcedure,
  captureMutationAuditInputMiddleware,
  type TrpcMutationProcedure,
  type TrpcProcedureRecord,
  type TrpcQueryProcedure,
} from "../../trpc/trpc.middleware.js";

export interface AdminCatalogDeps {
  readonly projectAdminService: ProjectAdminService;
}

const groupIdInputSchema = z.object({ groupId: z.uuid() });
const groupArchiveInputSchema = z.object({
  groupId: z.uuid(),
  expectedUpdatedAt: z.coerce.date().optional(),
});
const projectArchiveInputSchema = z.object({
  projectId: z.uuid(),
  expectedUpdatedAt: z.coerce.date().optional(),
});
const projectIdInputSchema = z.object({ projectId: z.uuid() });
const productIdInputSchema = z.object({ productId: z.uuid() });
const productIdsInputSchema = z.object({ productIds: z.array(z.uuid()) });
const stageAssignmentIdInputSchema = z.object({
  id: z.uuid(),
  expectedUserId: z.uuid().optional(),
});
const saveStageAssignmentInputSchema = z.object({
  userId: z.uuid(),
  stageId: z.uuid(),
  projectId: z.uuid(),
  expectedUserId: z.uuid().nullable().optional(),
});

interface AdminCatalogProceduresFields {
  saveReportingGroup: TrpcMutationProcedure<
    z.input<typeof reportingGroupSaveInputSchema>,
    Awaited<ReturnType<ProjectAdminService["upsertReportingGroup"]>>
  >;
  archiveReportingGroup: TrpcMutationProcedure<
    z.input<typeof groupArchiveInputSchema>,
    Awaited<ReturnType<ProjectAdminService["archiveReportingGroup"]>>
  >;
  saveProject: TrpcMutationProcedure<
    z.input<typeof adminProjectSaveInputSchema>,
    Awaited<ReturnType<ProjectAdminService["upsertProject"]>>
  >;
  deleteProject: TrpcMutationProcedure<
    z.input<typeof projectArchiveInputSchema>,
    Awaited<ReturnType<ProjectAdminService["removeProject"]>>
  >;
  saveStageAssignment: TrpcMutationProcedure<
    z.input<typeof saveStageAssignmentInputSchema>,
    Awaited<ReturnType<ProjectAdminService["saveStageAssignment"]>>
  >;
  deleteStageAssignment: TrpcMutationProcedure<
    z.input<typeof stageAssignmentIdInputSchema>,
    Awaited<ReturnType<ProjectAdminService["deleteStageAssignment"]>>
  >;
  listStageAssignments: TrpcQueryProcedure<
    z.input<typeof projectIdInputSchema>,
    Awaited<ReturnType<ProjectAdminService["listStageAssignments"]>>
  >;
  listStages: TrpcQueryProcedure<void, Awaited<ReturnType<ProjectAdminService["listStages"]>>>;
  listStageAssignmentCounts: TrpcQueryProcedure<
    void,
    Awaited<ReturnType<ProjectAdminService["listStageAssignmentCounts"]>>
  >;
  attachProductToGroup: TrpcMutationProcedure<
    z.input<typeof groupProductEdgeInputSchema>,
    Awaited<ReturnType<ProjectAdminService["attachProductToGroup"]>>
  >;
  detachProductFromGroup: TrpcMutationProcedure<
    z.input<typeof groupProductEdgeInputSchema>,
    Awaited<ReturnType<ProjectAdminService["detachProductFromGroup"]>>
  >;
  listGroupProducts: TrpcQueryProcedure<
    z.input<typeof groupIdInputSchema>,
    Awaited<ReturnType<ProjectAdminService["listGroupProducts"]>>
  >;
  listProductGroups: TrpcQueryProcedure<
    z.input<typeof productIdInputSchema>,
    Awaited<ReturnType<ProjectAdminService["listProductGroups"]>>
  >;
  listProductGroupOwnership: TrpcQueryProcedure<
    z.input<typeof productIdsInputSchema>,
    Awaited<ReturnType<ProjectAdminService["listProductGroupOwnership"]>>
  >;
}

export type AdminCatalogProcedures = TrpcProcedureRecord<AdminCatalogProceduresFields>;

function reportingGroupProcedures(deps: AdminCatalogDeps) {
  return {
    saveReportingGroup: adminProcedure
      .input(reportingGroupSaveInputSchema)
      .use(captureMutationAuditInputMiddleware)
      .mutation(({ input }) =>
        withDomainErrorMapping(() => deps.projectAdminService.upsertReportingGroup(input)),
      ),

    archiveReportingGroup: adminProcedure
      .input(groupArchiveInputSchema)
      .use(captureMutationAuditInputMiddleware)
      .mutation(({ input }) =>
        withDomainErrorMapping(() =>
          input.expectedUpdatedAt
            ? deps.projectAdminService.archiveReportingGroup(input.groupId, input.expectedUpdatedAt)
            : deps.projectAdminService.archiveReportingGroup(input.groupId),
        ),
      ),
  };
}

function projectProcedures(deps: AdminCatalogDeps) {
  return {
    saveProject: adminProcedure
      .input(adminProjectSaveInputSchema)
      .use(captureMutationAuditInputMiddleware)
      .mutation(({ input }) =>
        withDomainErrorMapping(() => deps.projectAdminService.upsertProject(input)),
      ),

    deleteProject: adminProcedure
      .input(projectArchiveInputSchema)
      .use(captureMutationAuditInputMiddleware)
      .mutation(({ input }) =>
        withDomainErrorMapping(() =>
          input.expectedUpdatedAt
            ? deps.projectAdminService.removeProject(input.projectId, input.expectedUpdatedAt)
            : deps.projectAdminService.removeProject(input.projectId),
        ),
      ),
  };
}

function stageAssignmentMutationProcedures(deps: AdminCatalogDeps) {
  return {
    saveStageAssignment: adminProcedure
      .input(saveStageAssignmentInputSchema)
      .use(captureMutationAuditInputMiddleware)
      .mutation(({ input }) =>
        withDomainErrorMapping(() => deps.projectAdminService.saveStageAssignment(input)),
      ),

    deleteStageAssignment: adminProcedure
      .input(stageAssignmentIdInputSchema)
      .use(captureMutationAuditInputMiddleware)
      .mutation(({ input }) =>
        withDomainErrorMapping(() =>
          deps.projectAdminService.deleteStageAssignment(input.id, input.expectedUserId),
        ),
      ),
  };
}

function stageAssignmentReadProcedures(deps: AdminCatalogDeps) {
  return {
    listStageAssignments: adminProcedure
      .input(projectIdInputSchema)
      .query(({ input }) =>
        withDomainErrorMapping(() =>
          deps.projectAdminService.listStageAssignments(input.projectId),
        ),
      ),

    // Full SDLC stage catalogue. Used by the Stage Assignment editor so it
    // can render *every* stage (including unassigned ones), not just the
    // stages that already have an assignment row for the project.
    listStages: adminProcedure.query(() =>
      withDomainErrorMapping(() => deps.projectAdminService.listStages()),
    ),

    // Per-project assignment count for the products-tab "X/7 stages"
    // header. Light query (single GROUP BY) so we can render the count
    // without loading every assignment row.
    listStageAssignmentCounts: adminProcedure.query(() =>
      withDomainErrorMapping(() => deps.projectAdminService.listStageAssignmentCounts()),
    ),
  };
}

// Group↔Product edges: attach upserts / detach deleteMany so double-click
// is harmless. Generic mutation audit only (no dedicated SIEM event).
function groupProductEdgeMutationProcedures(deps: AdminCatalogDeps) {
  return {
    attachProductToGroup: adminProcedure
      .input(groupProductEdgeInputSchema)
      .use(captureMutationAuditInputMiddleware)
      .mutation(({ input }) =>
        withDomainErrorMapping(() => deps.projectAdminService.attachProductToGroup(input)),
      ),

    detachProductFromGroup: adminProcedure
      .input(groupProductEdgeInputSchema)
      .use(captureMutationAuditInputMiddleware)
      .mutation(({ input }) =>
        withDomainErrorMapping(() => deps.projectAdminService.detachProductFromGroup(input)),
      ),
  };
}

function groupProductLookupProcedures(deps: AdminCatalogDeps) {
  return {
    listGroupProducts: adminProcedure
      .input(groupIdInputSchema)
      .query(({ input }) =>
        withDomainErrorMapping(() => deps.projectAdminService.listGroupProducts(input.groupId)),
      ),

    listProductGroups: adminProcedure
      .input(productIdInputSchema)
      .query(({ input }) =>
        withDomainErrorMapping(() => deps.projectAdminService.listProductGroups(input.productId)),
      ),

    // Batched owning-group lookup: one query resolves the owning group for
    // every requested product, so the "products attached" editor no longer
    // fans out one listProductGroups call per active product.
    listProductGroupOwnership: adminProcedure
      .input(productIdsInputSchema)
      .query(({ input }) =>
        withDomainErrorMapping(() =>
          deps.projectAdminService.listProductGroupOwnership(input.productIds),
        ),
      ),
  };
}

export function createAdminCatalogProcedures(deps: AdminCatalogDeps): AdminCatalogProcedures {
  return {
    ...reportingGroupProcedures(deps),
    ...projectProcedures(deps),
    ...stageAssignmentMutationProcedures(deps),
    ...stageAssignmentReadProcedures(deps),
    ...groupProductEdgeMutationProcedures(deps),
    ...groupProductLookupProcedures(deps),
  };
}
