import { Lock } from "lucide-react";
import type { JSX } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { stageDisplayName } from "../../../../shared/lib/format/stage-label";
import { HintTooltip } from "../../../../shared/ui/report-shell/reason-tooltip";
import { STAGE_ICONS, STATUS_CONFIG } from "../../model/lead-submit-readiness/stage-chip-config";
import { stageShortLabel } from "../../model/stage-ownership/stage-tags";
import type { StageAssignment } from "../../model/status-overview-next-step/types";

const ASSIGNEE_FONT_WEIGHT_MINE = 600;
const ASSIGNEE_FONT_WEIGHT_OTHER = 400;

function StageIconGlyph({ stageName }: { readonly stageName: string }) {
  const StageIcon = STAGE_ICONS[stageName];
  if (!StageIcon) return null;
  return <StageIcon className="inline-block h-[12px] w-[12px] shrink-0" aria-hidden="true" />;
}

function LockBadge() {
  return (
    <span
      className="absolute -top-1.5 -right-1.5 inline-flex h-4 w-4 items-center justify-center rounded-full border border-[var(--card-surface-border)] bg-[var(--color-card)]"
      aria-hidden="true"
    >
      <Lock className="h-[9px] w-[9px] text-[var(--color-muted-foreground)]" />
    </span>
  );
}

export function StageChipContent({
  stage,
  isLocked,
}: {
  readonly stage: StageAssignment;
  readonly isLocked: boolean;
}): JSX.Element {
  const locale = useAppLocale();
  const displayName = stageDisplayName(stage.stageName, locale);
  return (
    <>
      <span className="flex min-w-0 items-center gap-2 truncate lg:gap-1.5">
        <StageIconGlyph stageName={stage.stageName} />
        <span className="min-w-0 truncate xl:hidden">{stageShortLabel(displayName)}</span>
        <span className="hidden whitespace-nowrap xl:inline">{displayName}</span>
      </span>
      <span
        aria-hidden="true"
        data-testid="stage-status-glyph"
        data-status={stage.status}
        className="ml-auto inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-current/25 text-xs font-bold lg:h-4 lg:w-4"
      >
        {STATUS_CONFIG[stage.status].icon}
      </span>
      {isLocked && <LockBadge />}
    </>
  );
}

export function AssigneeLabel({ stage }: { readonly stage: StageAssignment }): JSX.Element {
  const t = useTranslations("leadOverview");
  const isMine = stage.ownership === "mine";
  const assignee = stage.assignee ?? t("sh.un");
  return (
    <HintTooltip content={assignee} onlyWhenClipped>
      <span
        className="block max-w-full truncate text-xs"
        style={{
          color: isMine ? "var(--color-brand-accent)" : "var(--color-muted-foreground)",
          fontWeight: isMine ? ASSIGNEE_FONT_WEIGHT_MINE : ASSIGNEE_FONT_WEIGHT_OTHER,
        }}
      >
        {stage.assignee ?? "—"}
      </span>
    </HintTooltip>
  );
}
