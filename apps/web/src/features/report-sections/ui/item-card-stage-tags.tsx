import { Badge } from "@weeklyreport/ui/components/ui/badge";
import type { JSX } from "react";

import { useAppLocale, useTranslations } from "../../../i18n/provider";
import { stageDisplayList, stageDisplayName } from "../../../shared/lib/format/stage/stage-label";
import { HintTooltip } from "../../../shared/ui/report-shell/reason-tooltip";
import type { ItemCardStageTags } from "../model/stage-ownership/stage-tags";

function HiddenStagesBadge({ label, count }: { readonly label: string; readonly count: number }) {
  return (
    <HintTooltip content={label} describedBy>
      <Badge tone="neutral" className="w-fit px-2">
        +{count}
      </Badge>
    </HintTooltip>
  );
}

export function ItemCardStageTagsRow(props: ItemCardStageTags): JSX.Element | null {
  const t = useTranslations("leadBoard");
  const locale = useAppLocale();
  if (props.isActivityItem) return null;
  const { stageTags, visibleStageTags, hiddenStageCount } = props;
  // Product items always carry at least one stage. An empty value is not a
  // supported product state, so do not expose a synthetic warning in the UI.
  if (stageTags.length === 0) return null;
  const stagesLabel = stageDisplayList(stageTags, locale);
  return (
    <span
      role="group"
      className="inline-flex min-w-0 flex-wrap items-center justify-end gap-1"
      aria-label={t("card.stages", { stages: stagesLabel })}
    >
      {visibleStageTags.map((stage) => {
        const label = stageDisplayName(stage, locale);
        return (
          <HintTooltip key={stage} content={label} onlyWhenClipped>
            <Badge tone="primary" className="max-w-23 truncate px-2">
              {label}
            </Badge>
          </HintTooltip>
        );
      })}
      {hiddenStageCount > 0 && <HiddenStagesBadge label={stagesLabel} count={hiddenStageCount} />}
    </span>
  );
}
