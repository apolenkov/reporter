import {
  aiPromptActivationInputSchema,
  aiPromptBundleReadSchema,
  aiPromptCatalogReadSchema,
  aiPromptDiscardInputSchema,
  aiPromptDiscardResultSchema,
  aiPromptDraftInputSchema,
  aiPromptFeatureInputSchema,
  aiPromptFeatureReadSchema,
  aiPromptOperationResultSchema,
  aiPromptRestoreInputSchema,
} from "@weeklyreport/shared";
import type { z } from "zod";

import type { AiPromptService } from "../../../../modules/ai-prompts/index.js";
import { withDomainErrorMapping } from "../../trpc/trpc.error-mapper.js";
import {
  adminProcedure,
  captureMutationAuditInputMiddleware,
  type TrpcMutationProcedure,
  type TrpcProcedureRecord,
  type TrpcQueryProcedure,
} from "../../trpc/trpc.middleware.js";

export interface AdminAiPromptDeps {
  aiPromptService: AiPromptService;
}

interface AdminAiPromptProceduresFields {
  list: TrpcQueryProcedure<void, z.output<typeof aiPromptCatalogReadSchema>>;
  get: TrpcQueryProcedure<
    z.input<typeof aiPromptFeatureInputSchema>,
    z.output<typeof aiPromptFeatureReadSchema>
  >;
  draft: TrpcMutationProcedure<
    z.input<typeof aiPromptDraftInputSchema>,
    z.output<typeof aiPromptBundleReadSchema>
  >;
  activate: TrpcMutationProcedure<
    z.input<typeof aiPromptActivationInputSchema>,
    z.output<typeof aiPromptOperationResultSchema>
  >;
  restore: TrpcMutationProcedure<
    z.input<typeof aiPromptRestoreInputSchema>,
    z.output<typeof aiPromptOperationResultSchema>
  >;
  discard: TrpcMutationProcedure<
    z.input<typeof aiPromptDiscardInputSchema>,
    z.output<typeof aiPromptDiscardResultSchema>
  >;
}

export type AdminAiPromptProcedures = TrpcProcedureRecord<AdminAiPromptProceduresFields>;

type PromptAuthoringProcedures = Pick<AdminAiPromptProcedures, "list" | "get" | "draft">;
type PromptReleaseProcedures = Pick<AdminAiPromptProcedures, "activate" | "restore" | "discard">;

function createPromptAuthoringProcedures(deps: AdminAiPromptDeps): PromptAuthoringProcedures {
  return {
    list: adminProcedure
      .output(aiPromptCatalogReadSchema)
      .query(() => withDomainErrorMapping(() => deps.aiPromptService.list())),
    get: adminProcedure
      .input(aiPromptFeatureInputSchema)
      .output(aiPromptFeatureReadSchema)
      .query(({ input }) =>
        withDomainErrorMapping(() => deps.aiPromptService.read(input.featureKey)),
      ),
    draft: adminProcedure
      .input(aiPromptDraftInputSchema)
      .use(captureMutationAuditInputMiddleware)
      .output(aiPromptBundleReadSchema)
      .mutation(({ input, ctx }) =>
        withDomainErrorMapping(() => deps.aiPromptService.draft(input, ctx.session.userId)),
      ),
  };
}

function createPromptReleaseProcedures(deps: AdminAiPromptDeps): PromptReleaseProcedures {
  return {
    activate: adminProcedure
      .input(aiPromptActivationInputSchema)
      .use(captureMutationAuditInputMiddleware)
      .output(aiPromptOperationResultSchema)
      .mutation(({ input, ctx }) =>
        withDomainErrorMapping(() => deps.aiPromptService.activate(input, ctx.session.userId)),
      ),
    restore: adminProcedure
      .input(aiPromptRestoreInputSchema)
      .use(captureMutationAuditInputMiddleware)
      .output(aiPromptOperationResultSchema)
      .mutation(({ input, ctx }) =>
        withDomainErrorMapping(() => deps.aiPromptService.restore(input, ctx.session.userId)),
      ),
    discard: adminProcedure
      .input(aiPromptDiscardInputSchema)
      .use(captureMutationAuditInputMiddleware)
      .output(aiPromptDiscardResultSchema)
      .mutation(({ input, ctx }) =>
        withDomainErrorMapping(() => deps.aiPromptService.discard(input, ctx.session.userId)),
      ),
  };
}

export function createAdminAiPromptProcedures(deps: AdminAiPromptDeps): AdminAiPromptProcedures {
  return { ...createPromptAuthoringProcedures(deps), ...createPromptReleaseProcedures(deps) };
}
