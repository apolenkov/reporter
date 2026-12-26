import type { AiProviderConfigurationRead } from "@weeklyreport/shared";

import type { AppTranslator } from "../../../../i18n/provider";

type RevisionRead = AiProviderConfigurationRead;

export interface ActionSituation {
  readonly lifecycle: RevisionRead["lifecycle"] | null;
  readonly revisionId: string | null;
  readonly executionPending: boolean;
}

export const actionCopy = (
  { lifecycle, revisionId, executionPending }: ActionSituation,
  t: AppTranslator<"adminAi">,
): string => {
  if (executionPending) return t("actions.guidancePending");
  if (lifecycle === "validated") return t("actions.guidanceValidated");
  if (lifecycle === "preparing") {
    return t("actions.guidancePreparing");
  }
  if (lifecycle === "active") {
    return t("actions.guidanceActive");
  }
  if (revisionId) return t("actions.guidanceDraft");
  return t("actions.guidanceNew");
};

export const testButtonLabel = (
  state: NonNullable<RevisionRead["latestExecution"]>["state"] | undefined,
  t: AppTranslator<"adminAi">,
): string => {
  if (state === "queued") return t("actions.queued");
  if (state === "running") return t("actions.testing");
  return t("actions.test");
};
