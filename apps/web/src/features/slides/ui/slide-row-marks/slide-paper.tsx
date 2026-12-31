"use client";

import { trafficLightToCanonical } from "@weeklyreport/shared";
import type { JSX } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { stageDisplayList } from "../../../../shared/lib/format/stage/stage-label";
import { statusLabel } from "../../../../shared/lib/status/status-presentation";
import type { MeetingListKind } from "../../model/product-scope/meeting-column-height";
import type {
  MeetingDirection,
  MeetingProduct,
  MeetingRecord,
} from "../../model/product-scope/meeting-slide-products";

const KINDS: readonly MeetingListKind[] = ["risks", "current", "next", "decisions"];
const MUTED = "text-[var(--color-muted-foreground)]";

function useRecordFacts(record: MeetingRecord): readonly string[] {
  const t = useTranslations("siteSlides");
  const locale = useAppLocale();
  const labelled = (label: string, value: string | null) =>
    value === null ? [] : [`${label}: ${value}`];
  const stages = record.stages.length === 0 ? null : stageDisplayList(record.stages, locale);
  return [
    ...labelled(t("rows.detailImpact"), record.impact),
    ...labelled(t("rows.detailMitigation"), record.mitigation),
    ...labelled(t("rows.detailStages"), stages),
    ...labelled(t("rows.detailDirection"), record.directionName),
  ];
}

function PaperRecord({ record }: { readonly record: MeetingRecord }) {
  const t = useTranslations("siteSlides");
  const facts = useRecordFacts(record);
  // A decision has no state: its word would only repeat the heading.
  const byline = [record.author, record.kind === "decisions" ? null : record.stateWord];
  return (
    <li data-record-id={record.id} className="break-inside-avoid break-words">
      <p>
        {record.rank === null ? null : <b>{t("header.priorityBadge")} </b>}
        {record.text} <span className={MUTED}>{`· ${byline.filter(Boolean).join(" · ")}`}</span>
      </p>
      {facts.map((fact) => (
        <p key={fact} className={MUTED}>
          {fact}
        </p>
      ))}
    </li>
  );
}

function PaperDirection({ line }: { readonly line: MeetingDirection }) {
  const locale = useAppLocale();
  const word =
    line.status === null
      ? null
      : statusLabel(trafficLightToCanonical(line.status), "print", locale);
  // The note of a mark no risk explains has no name; its tail is the whole line.
  const parts = line.name === "" ? [line.tail] : [line.name, word, line.note];
  return <li className="break-words">{parts.filter(Boolean).join(" · ")}</li>;
}

function PaperDirections({ product }: { readonly product: MeetingProduct }) {
  const marks = product.lines.filter((line) => line.name === "");
  const lines = [...(product.weeklyNotes ?? []), ...product.directions, ...marks];
  if (lines.length === 0) return null;
  return (
    <ul className="space-y-2">
      {lines.map((line) => (
        <PaperDirection key={line.id} line={line} />
      ))}
    </ul>
  );
}

function PaperProduct({ product }: { readonly product: MeetingProduct }) {
  const t = useTranslations("siteSlides");
  const locale = useAppLocale();
  const { title, owner, status } = product;
  const filled = KINDS.filter((kind) => product[kind].length > 0);
  const pending = product.counters.current + product.counters.risks > 0;
  return (
    <section aria-label={title} className="space-y-4">
      <h2 className="text-lg font-bold break-words">
        {[title, owner, statusLabel(trafficLightToCanonical(status), "print", locale)]
          .filter(Boolean)
          .join(" · ")}
      </h2>
      <PaperDirections product={product} />
      {filled.length === 0 && !product.weeklyNotes?.length ? (
        <p className={MUTED}>{t(pending ? "meeting.pending" : "meeting.empty")}</p>
      ) : null}
      {filled.map((kind) => (
        <div key={kind} className="space-y-2">
          <h3 className="break-after-avoid font-semibold">{t(`meeting.headings.${kind}`)}</h3>
          <ul className="space-y-2">
            {product[kind].map((record) => (
              <PaperRecord key={`${record.author}:${record.id}`} record={record} />
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}

/** The whole deck as a document: every record once, with what the scene leaves out. */
export function SlidePaper({
  products,
}: {
  readonly products: readonly MeetingProduct[];
}): JSX.Element {
  return (
    <div data-testid="slide-paper" className="space-y-5 text-sm text-[var(--color-foreground)]">
      {products.map((product) => (
        <PaperProduct key={product.key} product={product} />
      ))}
    </div>
  );
}
