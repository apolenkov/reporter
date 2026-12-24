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
  testPending: boolean,
  state: NonNullable<RevisionRead["latestExecution"]>["state"] | undefined,
  t: AppTranslator<"adminAi">,
): string => {
  if (testPending) return t("actions.testing");
  if (state === "queued") return t("actions.queued");
  if (state === "running") return t("actions.testing");
  return t("actions.test");
};

export const activateButtonLabel = (
  pending: boolean,
  preparing: boolean,
  t: AppTranslator<"adminAi">,
): string => {
  if (pending) return t("actions.activating");
  return preparing ? t("actions.resumeActivation") : t("actions.activate");
};
