import {
  aiProviderConfigurationReadSchema,
  aiProviderControlReadSchema,
  aiProviderDiscardResultSchema,
  aiProviderDraftSchema,
  aiProviderPreparationProgressSchema,
  aiProviderRevisionInputSchema,
} from "@weeklyreport/shared";
import type { z } from "zod";

import type { AiProviderConfigurationService } from "../../../../modules/ai-provider/index.js";
import { withDomainErrorMapping } from "../../trpc/trpc.error-mapper.js";
import {
  adminProcedure,
  captureMutationAuditInputMiddleware,
  type TrpcMutationProcedure,
  type TrpcProcedureRecord,
  type TrpcQueryProcedure,
} from "../../trpc/trpc.middleware.js";

export interface AdminAiProviderDeps {
  aiProviderService: AiProviderConfigurationService;
}

interface AdminAiProviderProceduresFields {
  get: TrpcQueryProcedure<void, z.output<typeof aiProviderControlReadSchema>>;
  save: TrpcMutationProcedure<
    z.input<typeof aiProviderDraftSchema>,
    z.output<typeof aiProviderConfigurationReadSchema>
  >;
  test: TrpcMutationProcedure<
    z.input<typeof aiProviderRevisionInputSchema>,
    z.output<typeof aiProviderConfigurationReadSchema>
  >;
  activate: TrpcMutationProcedure<
    z.input<typeof aiProviderRevisionInputSchema>,
    z.output<typeof aiProviderControlReadSchema>
  >;
  disable: TrpcMutationProcedure<void, z.output<typeof aiProviderControlReadSchema>>;
  restore: TrpcMutationProcedure<
    z.input<typeof aiProviderRevisionInputSchema>,
    z.output<typeof aiProviderControlReadSchema>
  >;
  discard: TrpcMutationProcedure<
    z.input<typeof aiProviderRevisionInputSchema>,
    z.output<typeof aiProviderDiscardResultSchema>
  >;
  progress: TrpcQueryProcedure<
    z.input<typeof aiProviderRevisionInputSchema>,
    z.output<typeof aiProviderPreparationProgressSchema>
  >;
}

export type AdminAiProviderProcedures = TrpcProcedureRecord<AdminAiProviderProceduresFields>;

type ProviderSetupProcedures = Pick<
  AdminAiProviderProcedures,
  "get" | "save" | "test" | "progress"
>;
type ProviderSwitchProcedures = Pick<AdminAiProviderProcedures, "activate" | "disable" | "restore">;

function createProviderSetupProcedures(deps: AdminAiProviderDeps): ProviderSetupProcedures {
  return {
    get: adminProcedure
      .output(aiProviderControlReadSchema)
      .query(() => withDomainErrorMapping(() => deps.aiProviderService.read())),
    save: adminProcedure
      .input(aiProviderDraftSchema)
      .use(captureMutationAuditInputMiddleware)
      .output(aiProviderConfigurationReadSchema)
      .mutation(({ input, ctx }) =>
        withDomainErrorMapping(() => deps.aiProviderService.save(input, ctx.session.userId)),
      ),
    test: adminProcedure
      .input(aiProviderRevisionInputSchema)
      .use(captureMutationAuditInputMiddleware)
      .output(aiProviderConfigurationReadSchema)
      .mutation(({ input, ctx }) =>
        withDomainErrorMapping(() =>
          deps.aiProviderService.test(input.revisionId, ctx.session.userId),
        ),
      ),
    progress: adminProcedure
      .input(aiProviderRevisionInputSchema)
      .output(aiProviderPreparationProgressSchema)
      .query(({ input }) =>
        withDomainErrorMapping(() => deps.aiProviderService.progress(input.revisionId)),
      ),
  };
}

function createProviderSwitchProcedures(deps: AdminAiProviderDeps): ProviderSwitchProcedures {
  return {
    activate: adminProcedure
      .input(aiProviderRevisionInputSchema)
      .use(captureMutationAuditInputMiddleware)
      .output(aiProviderControlReadSchema)
      .mutation(({ input, ctx }) =>
        withDomainErrorMapping(() =>
          deps.aiProviderService.activate(input.revisionId, ctx.session.userId),
        ),
      ),
    disable: adminProcedure
      .output(aiProviderControlReadSchema)
      .mutation(({ ctx }) =>
        withDomainErrorMapping(() => deps.aiProviderService.disable(ctx.session.userId)),
      ),
    restore: adminProcedure
      .input(aiProviderRevisionInputSchema)
      .use(captureMutationAuditInputMiddleware)
      .output(aiProviderControlReadSchema)
      .mutation(({ input, ctx }) =>
        withDomainErrorMapping(() =>
          deps.aiProviderService.restore(input.revisionId, ctx.session.userId),
        ),
      ),
  };
}

export function createAdminAiProviderProcedures(
  deps: AdminAiProviderDeps,
): AdminAiProviderProcedures {
  return {
    ...createProviderSetupProcedures(deps),
    ...createProviderSwitchProcedures(deps),
    discard: adminProcedure
      .input(aiProviderRevisionInputSchema)
      .use(captureMutationAuditInputMiddleware)
      .output(aiProviderDiscardResultSchema)
      .mutation(({ input, ctx }) =>
        withDomainErrorMapping(() =>
          deps.aiProviderService.discard(input.revisionId, ctx.session.userId),
        ),
      ),
  };
}
