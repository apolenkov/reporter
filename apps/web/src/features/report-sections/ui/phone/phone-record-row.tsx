"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import { CircleHelp } from "lucide-react";
import { type JSX, type RefObject, useId } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import type { StatusOverviewItem } from "../../model/status-overview-next-step/status-overview";
import { StageIcon } from "../overview-record-context/overview-stages";
import type { ActionProps } from "../status-overview-inline-item-editor/status-overview-item-actions";
import { ProgressIcon } from "../status-overview-inline-item-editor/status-overview-item-icons";
import {
  RecordConfirmation,
  statusOverviewProgressLabel,
} from "../status-overview-item-metadata/status-overview-item-metadata";
import { titleAriaLabel } from "../status-overview-item-metadata/status-overview-item-title";
import { useStageDescription } from "../week-page/week-columns";
import { type PhoneRecordLine, PhoneRecordMenu } from "./phone-record-menu";

export interface PhoneRecordRowProps {
  readonly actions: ActionProps;
  readonly line: PhoneRecordLine & {
    readonly dirty: boolean;
    readonly editor: object | null;
    readonly reading: boolean;
  };
  readonly triggerRef: RefObject<HTMLButtonElement | null>;
}

function progressStatus(item: StatusOverviewItem) {
  if (item.source === "next") return "planned";
  return item.resolution ? "wont_do" : item.workflowStatus;
}

function unanswered(item: StatusOverviewItem) {
  return item.source === "previous" && item.verdict === "pending";
}

function useStatusWord(item: StatusOverviewItem): string {
  const t = useTranslations("leadOverview");
  const tc = useTranslations("common");
  const locale = useAppLocale();
  if (unanswered(item)) return t("mt.na");
  if (item.needsConfirmation) return t("mt.ns2");
  // A step for the next week is a plan, whatever the record it came from says.
  return item.source === "next"
    ? tc("progress.planned")
    : statusOverviewProgressLabel(item, locale);
}

interface StatusLineProps {
  readonly id?: string;
  readonly item: StatusOverviewItem;
  readonly dirty: boolean;
}

export function PhoneRecordStatus({ id, item, dirty }: StatusLineProps): JSX.Element {
  const t = useTranslations("leadOverview");
  const facts = [
    useStatusWord(item),
    item.priorityRank == null ? null : t("sh.pr"),
    dirty ? t("mt.ns") : null,
  ].filter(Boolean);
  return (
    <span
      id={id}
      data-record-status=""
      className={`flex min-w-0 items-center gap-1 text-xs font-normal [&_svg]:size-4 ${
        item.needsConfirmation ? "text-status-at-risk-fg" : "text-muted-foreground"
      }`}
    >
      {item.needsConfirmation || unanswered(item) ? (
        <CircleHelp aria-hidden="true" className="shrink-0" />
      ) : (
        <ProgressIcon status={progressStatus(item)} />
      )}
      <span className="min-w-0">{facts.join(" · ")}</span>
    </span>
  );
}

function RecordStages({ names }: { readonly names: readonly string[] }) {
  if (names.length === 0) return null;
  return (
    <span
      aria-hidden="true"
      className="ms-1 flex max-w-1/2 shrink-0 flex-wrap justify-end gap-0.5 [&>svg]:shrink-0"
    >
      {names.map((name) => (
        <StageIcon key={name} name={name} />
      ))}
    </span>
  );
}

type RowTitleProps = Pick<PhoneRecordRowProps, "actions" | "line" | "triggerRef">;

function usePhoneTitle(item: StatusOverviewItem, editable: boolean): string {
  const t = useTranslations("leadOverview");
  const tc = useTranslations("common");
  return titleAriaLabel({ item, editable, t, tc, priorityInDescription: true });
}

// Announce the status once as a description and extend the tap target over it.
function RowTitle({ actions, line, triggerRef }: RowTitleProps) {
  const { item } = actions;
  const label = usePhoneTitle(item, line.editable);
  const statusId = useId();
  const stages = useStageDescription(item, actions.activity);
  return (
    <div className="relative grid min-h-13 min-w-0 flex-1 content-center gap-0.5">
      <Button
        variant="bare"
        type="button"
        ref={triggerRef}
        data-overview-focus={`title:${item.source}:${item.stableId ?? item.key}`}
        data-editable={line.editable}
        data-priority={item.priorityRank == null ? undefined : true}
        aria-label={label}
        aria-describedby={stages.id ? `${statusId} ${stages.id}` : statusId}
        aria-expanded={line.editor !== null || line.reading}
        aria-haspopup="dialog"
        onClick={line.openRecord}
        className="flex min-w-0 items-center rounded-md text-left after:absolute after:inset-0"
      >
        <span className="min-w-0 truncate text-sm">{item.text}</span>
        <RecordStages names={stages.names} />
      </Button>
      <PhoneRecordStatus id={statusId} item={item} dirty={line.dirty} />
      {stages.node}
    </div>
  );
}

/** One record in two lines: the text, and below it the status and the priority. */
export function PhoneRecordRow(props: PhoneRecordRowProps): JSX.Element {
  const { actions, line } = props;
  const { item, onClarify } = actions;
  return (
    <div className="phone-week-record flex w-full min-w-0 items-center gap-2">
      <RowTitle {...props} />
      {onClarify ? <RecordConfirmation item={item} onClarify={onClarify} compact /> : null}
      <PhoneRecordMenu actions={actions} line={line} />
    </div>
  );
}
