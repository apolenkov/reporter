"use client";

import { trafficLightToCanonical } from "@weeklyreport/shared";
import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { StatusGlyph } from "../../../../shared/ui/feedback/slide-status-badge";
import type {
  MeetingDirection,
  MeetingRecord,
} from "../../model/product-scope/meeting-slide-products";
import { RecordEditButton } from "./record-edit";

const CARD_TONE = {
  blocked: {
    card: "border-l-[var(--color-destructive)] bg-[var(--color-status-blocked-bg)]",
    head: "text-[var(--color-destructive-emphasis)]",
  },
  atRisk: {
    card: "border-l-[var(--color-status-at-risk-border)] bg-[var(--color-status-at-risk-bg)]",
    head: "text-[var(--color-status-at-risk-fg)]",
  },
} as const;

export function MeetingRiskCard({ record }: { readonly record: MeetingRecord }): JSX.Element {
  const t = useTranslations("siteSlides");
  const blocked = record.tone === "blocked";
  const tone = blocked ? CARD_TONE.blocked : CARD_TONE.atRisk;
  return (
    <li
      data-record-id={record.id}
      className={`group relative flex flex-[1_0_auto] flex-col justify-center rounded-[0.556em] border-l-[0.278em] p-[0.444em_0.667em] ${tone.card}`}
    >
      <div className={`mb-[0.111em] flex items-center gap-[0.389em] ${tone.head}`}>
        <StatusGlyph status={blocked ? "blocked" : "at-risk"} className="size-[1.111em]" />
        <b>{blocked ? t("meeting.kindBlocker") : t("meeting.kindRisk")}</b>
        <span className="ml-auto whitespace-nowrap text-[var(--color-muted-foreground)]">
          {record.author}
        </span>
      </div>
      <p className="break-words">{record.text}</p>
      {record.impactLine === null ? null : (
        <p className="break-words text-[var(--color-muted-foreground)]">{record.impactLine}</p>
      )}
      <RecordEditButton record={record} />
    </li>
  );
}

/** A blocked or at-risk direction, or the note of a mark that no risk explains. */
export function MeetingDirectionLine({ line }: { readonly line: MeetingDirection }): JSX.Element {
  return (
    <li className="flex gap-[0.5em] px-[0.056em] pt-[0.333em]">
      {line.status === null ? null : (
        <StatusGlyph status={trafficLightToCanonical(line.status)} className="size-[1.111em]" />
      )}
      <span className="min-w-0 break-words">
        {line.name === "" ? null : <b>{line.name} </b>}
        {line.tail}
      </span>
    </li>
  );
}
