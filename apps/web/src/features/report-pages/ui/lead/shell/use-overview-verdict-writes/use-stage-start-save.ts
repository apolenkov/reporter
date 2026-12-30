import { useState } from "react";

import { useTranslations } from "../../../../../../i18n/provider";
import {
  isUnstagedProject,
  type KanbanItem,
  ownedStagesForProject,
  type StatusOverviewCreateTarget,
} from "../../../../../report-sections";
import type { LeadFormEditorHandle } from "../use-lead-form-data/use-lead-form-editor";

type ReadyEditor = Extract<LeadFormEditorHandle, { status: "ready" }>;

export function stageStartStillEligible(
  section: ReadyEditor["draft"]["section"],
  productId: string,
  stages: readonly string[],
): boolean {
  if (stages.length === 0) return isUnstagedProject(section.projects, productId);
  const owned = ownedStagesForProject(section, productId);
  return stages.every((stage) => owned.includes(stage));
}

export type StageStartSave = (item: KanbanItem, action: (item: KanbanItem) => void) => void;

export function useStageStartSave(
  editor: ReadyEditor,
  target: StatusOverviewCreateTarget | null,
): {
  stageError: string | null;
  save: StageStartSave;
} {
  const t = useTranslations("leadErrors");
  const [stageError, setStageError] = useState<string | null>(null);
  const section = editor.draft.section;
  const save = (item: KanbanItem, action: (item: KanbanItem) => void) => {
    if (
      target?.stageName &&
      item.parent.kind === "product" &&
      !stageStartStillEligible(section, item.parent.id, item.stageNames)
    ) {
      setStageError(t("validation.currentOwnedStages"));
      return;
    }
    setStageError(null);
    action(item);
  };
  return { stageError, save };
}
