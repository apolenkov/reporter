"use client";

import {
  CalendarClock,
  CircleCheck,
  CirclePause,
  CirclePlay,
  CircleSlash,
  FileText,
  type LucideIcon,
  OctagonX,
  TriangleAlert,
} from "lucide-react";
import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import type { MeetingRecord } from "../../model/product-scope/meeting-slide-products";

const MUTED = "text-[var(--color-muted-foreground)]";

interface StateMark {
  readonly Icon: LucideIcon;
  readonly className: string;
}

// The shape carries the state; the hue only repeats it.
const STATE_MARKS: Readonly<Record<MeetingRecord["tone"], StateMark>> = {
  neutral: { Icon: CirclePlay, className: MUTED },
  planned: { Icon: CalendarClock, className: MUTED },
  note: { Icon: FileText, className: MUTED },
  completed: { Icon: CircleCheck, className: "text-[var(--color-primary)]" },
  "at-risk": { Icon: TriangleAlert, className: "text-[var(--color-status-at-risk-fg)]" },
  blocked: { Icon: OctagonX, className: "text-[var(--color-destructive)]" },
  paused: { Icon: CirclePause, className: "text-[var(--color-status-in-progress-fg)]" },
  postponed: { Icon: CircleSlash, className: MUTED },
};

function useStateWord(tone: MeetingRecord["tone"]): string {
  const t = useTranslations("common");
  const tSlides = useTranslations("siteSlides");
  const words: Readonly<Record<MeetingRecord["tone"], string>> = {
    neutral: t("progress.inProgress"),
    planned: t("progress.planned"),
    note: tSlides("rows.toneDecision"),
    completed: t("progress.done"),
    "at-risk": t("statuses.atRisk"),
    blocked: t("statuses.blocked"),
    paused: t("progress.paused"),
    postponed: t("progress.postponed"),
  };
  return words[tone];
}

// The author's name never breaks, as the line estimate assumes.
function RecordText({ record }: { readonly record: MeetingRecord }) {
  const t = useTranslations("siteSlides");
  return (
    <span className="min-w-0 break-words">
      {record.rank === null ? null : (
        <>
          <b className="rounded-[0.278em] bg-[var(--color-secondary)] px-[0.278em]">
            {t("header.priorityBadge", { rank: record.rank })}
          </b>{" "}
        </>
      )}
      {record.text} <span className={MUTED}>{`· ${record.author}`.replaceAll(" ", "\u00A0")}</span>
    </span>
  );
}

/** A row of current work: the state icon, then the text. */
export function MeetingCurrentRow({ record }: { readonly record: MeetingRecord }): JSX.Element {
  const word = useStateWord(record.tone);
  const { Icon, className } = STATE_MARKS[record.tone];
  return (
    <li
      data-record-id={record.id}
      className="flex min-h-[4em] flex-[1_0_auto] items-center gap-[0.556em] border-[var(--color-border-warm)] py-[0.278em] [&+li]:border-t"
    >
      <Icon className={`size-[1.111em] shrink-0 ${className}`} aria-hidden="true" />
      <span className="sr-only">{word}</span>
      <RecordText record={record} />
    </li>
  );
}

// A planned record and a decision take a plain dot; any other state shows its icon.
function PlainMarker({ tone }: { readonly tone: MeetingRecord["tone"] }) {
  if (tone === "planned" || tone === "note") {
    return (
      <span
        aria-hidden="true"
        className="absolute top-[0.5em] left-0 size-[0.333em] rounded-full bg-[var(--color-muted-foreground)]"
      />
    );
  }
  const { Icon, className } = STATE_MARKS[tone];
  return (
    <Icon
      className={`absolute top-[0.278em] left-0 size-[0.722em] ${className}`}
      aria-hidden="true"
    />
  );
}

/** A next plan or a decision. */
export function MeetingPlainRow({ record }: { readonly record: MeetingRecord }): JSX.Element {
  const word = useStateWord(record.tone);
  return (
    <li data-record-id={record.id} className="relative pl-[0.833em]">
      <PlainMarker tone={record.tone} />
      {record.tone === "note" ? null : <span className="sr-only">{word} </span>}
      <RecordText record={record} />
    </li>
  );
}
