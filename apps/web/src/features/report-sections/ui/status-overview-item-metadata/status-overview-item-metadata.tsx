import { Button } from "@weeklyreport/ui/components/ui/button";
import type { JSX } from "react";

import type { AppLocale } from "../../../../i18n/config";
import { useTranslations } from "../../../../i18n/provider";
import { createTranslatorFor } from "../../../../i18n/translate";
import type { StatusOverviewItem } from "../../model/status-overview-next-step/status-overview";
import type { ActionProps } from "../status-overview-inline-item-editor/status-overview-item-actions";
import { OutcomeAudit } from "../status-overview-outcome-audit/status-overview-outcome-audit";
import { WeekChangesLine } from "../week-changes/week-changes-line";

const PROGRESS_KEYS: Readonly<
  Record<
    StatusOverviewItem["workflowStatus"],
    | "progress.planned"
    | "progress.inProgress"
    | "progress.paused"
    | "progress.postponed"
    | "progress.done"
  >
> = {
  planned: "progress.planned",
  in_progress: "progress.inProgress",
  paused: "progress.paused",
  postponed: "progress.postponed",
  done: "progress.done",
};

function unconfirmedLabel(
  status: StatusOverviewItem["workflowStatus"],
  t: ReturnType<typeof createTranslatorFor<"leadOverview">>,
): string | null {
  if (status === "planned") return t("mt.pn");
  if (status === "in_progress") return t("mt.cn");
  return null;
}

/** Status text for the accessible name, including the carried states. */
export function statusOverviewProgressLabel(
  item: StatusOverviewItem,
  locale: AppLocale = "en",
): string {
  const t = createTranslatorFor(locale, "leadOverview");
  const tc = createTranslatorFor(locale, "common");
  if (item.resolution) return tc("progress.wontDo");
  const unconfirmed =
    item.needsConfirmation === true ? unconfirmedLabel(item.workflowStatus, t) : null;
  if (unconfirmed !== null) return unconfirmed;
  if (item.source === "current" && item.workflowStatus === "planned") return t("sh.ns2");
  return tc(PROGRESS_KEYS[item.workflowStatus]);
}

/** The cancellation reason stays visible on a resolved (Won't do) item. */
function ResolutionNote({ item }: { readonly item: StatusOverviewItem }): JSX.Element | null {
  const t = useTranslations("leadOverview");
  if (!item.resolution) return null;
  return (
    <p className="basis-full break-words text-compact text-[var(--color-muted-foreground)]">
      {t("mt.rn", { reason: item.resolution.reason })}
    </p>
  );
}

function ClarifyButton({
  item,
  onClarify,
}: {
  readonly item: StatusOverviewItem;
  readonly onClarify: NonNullable<ActionProps["onClarify"]>;
}) {
  const tg = useTranslations("guided");
  return (
    <Button
      variant="outline"
      size="sm"
      type="button"
      data-overview-focus={`clarify:${item.source}:${item.stableId ?? item.key}`}
      aria-label={tg("preview.clarifyLabel", { text: item.text })}
      onClick={() => {
        onClarify(item);
      }}
    >
      {tg("preview.clarify")}
    </Button>
  );
}

function RestoreButton({
  item,
  onRestorePlan,
}: {
  readonly item: StatusOverviewItem;
  readonly onRestorePlan: NonNullable<ActionProps["onRestorePlan"]>;
}) {
  const t = useTranslations("leadOverview");
  const focusKey = `restore:${item.source}:${item.stableId ?? item.key}`;
  return (
    <Button
      variant="bare"
      data-overview-focus={focusKey}
      onClick={() => {
        onRestorePlan(item, focusKey);
      }}
    >
      {t("mt.rs")}
    </Button>
  );
}

function PausedReason({ item }: { readonly item: StatusOverviewItem }) {
  if (item.source === "next" || item.workflowStatus !== "paused" || !item.pausedReason) return null;
  return (
    <p className="basis-full break-words text-compact text-muted-foreground">{item.pausedReason}</p>
  );
}

export function RecordConfirmation({
  item,
  onClarify,
}: Pick<ActionProps, "item" | "onClarify">): JSX.Element | null {
  const t = useTranslations("leadOverview");
  if (!item.needsConfirmation) return null;
  return (
    <>
      <span>{t("mt.ns2")}</span>
      {onClarify && <ClarifyButton item={item} onClarify={onClarify} />}
    </>
  );
}

interface RecordLineNotesProps {
  readonly item: StatusOverviewItem;
  readonly dirty: boolean;
  readonly onRestorePlan: ActionProps["onRestorePlan"];
}

/** Everything a record row says after its title and controls. */
export function RecordLineNotes({ item, dirty, onRestorePlan }: RecordLineNotesProps): JSX.Element {
  const t = useTranslations("leadOverview");
  return (
    <>
      {item.source === "current" && item.weekChanges && item.weekChanges.length > 0 ? (
        <WeekChangesLine changes={item.weekChanges} />
      ) : null}
      {dirty && <span className="text-compact text-muted-foreground">{t("mt.ns")}</span>}
      <PausedReason item={item} />
      {item.source !== "next" && (
        <>
          <ResolutionNote item={item} />
          <OutcomeAudit item={item} />
        </>
      )}
      {item.canRestore && onRestorePlan && (
        <RestoreButton item={item} onRestorePlan={onRestorePlan} />
      )}
    </>
  );
}
