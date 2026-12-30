import { Button } from "@weeklyreport/ui/components/ui/button";
import type { JSX } from "react";

import type { AppLocale } from "../../../../i18n/config";
import { useTranslations } from "../../../../i18n/provider";
import { createTranslatorFor } from "../../../../i18n/translate";
import { WeekRecordRow } from "../../../../shared/ui/layout/week-record-row";
import type { StatusOverviewItem } from "../../model/status-overview-next-step/status-overview";
import type { ActionProps } from "../status-overview-inline-item-editor/status-overview-item-actions";
import { OutcomeAudit } from "../status-overview-outcome-audit/status-overview-outcome-audit";
import { WeekChangesLine } from "../week-changes/week-changes-line";
import { useOverviewLayout } from "../week-page/overview-layout-context";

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
      className="h-auto min-h-11 max-w-full whitespace-normal"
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
      className="min-h-11 justify-self-start text-primary"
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
  compact,
}: Pick<ActionProps, "item" | "onClarify"> & { readonly compact?: boolean }): JSX.Element | null {
  const t = useTranslations("leadOverview");
  if (!item.needsConfirmation) return null;
  return (
    <>
      <span className={compact ? "sr-only" : undefined}>
        {onClarify || compact ? t("mt.ns2") : t("ctl.ns")}
      </span>
      {onClarify && <ClarifyButton item={item} onClarify={onClarify} />}
    </>
  );
}

interface RecordLineNotesProps {
  readonly item: StatusOverviewItem;
  readonly dirty: boolean;
  readonly onRestorePlan: ActionProps["onRestorePlan"];
}

interface WeekItemRowProps {
  readonly item: StatusOverviewItem;
  readonly title: JSX.Element;
  readonly controls: JSX.Element;
  readonly notes: JSX.Element;
}

/** Keep history after the main controls in tab order, using the full column for its actions. */
export function WeekItemRow({ item, title, controls, notes }: WeekItemRowProps): JSX.Element {
  const history = item.source === "current" && item.resolution !== null;
  return (
    <>
      <WeekRecordRow actions={controls}>
        {title}
        {!history && notes}
      </WeekRecordRow>
      {history && (
        <div className="week-record-notes flex min-w-0 basis-full empty:hidden flex-wrap items-center gap-x-4 wrap-anywhere">
          {notes}
        </div>
      )}
    </>
  );
}

/** Everything a record row says after its title and controls. */
export function RecordLineNotes({ item, dirty, onRestorePlan }: RecordLineNotesProps): JSX.Element {
  const t = useTranslations("leadOverview");
  const weekly = useOverviewLayout() === "week-page";
  const hasChanges = item.source === "current" && item.weekChanges && item.weekChanges.length > 0;
  const explainFirst = weekly && hasChanges && item.resolution !== null;
  return (
    <>
      {explainFirst && <ResolutionNote item={item} />}
      {hasChanges ? <WeekChangesLine changes={item.weekChanges} /> : null}
      {dirty && <span className="text-compact text-muted-foreground">{t("mt.ns")}</span>}
      <PausedReason item={item} />
      {item.source !== "next" && (
        <>
          {!explainFirst && <ResolutionNote item={item} />}
          {(!weekly || item.source === "previous") && <OutcomeAudit item={item} />}
        </>
      )}
      {item.canRestore && onRestorePlan && (
        <RestoreButton item={item} onRestorePlan={onRestorePlan} />
      )}
    </>
  );
}
