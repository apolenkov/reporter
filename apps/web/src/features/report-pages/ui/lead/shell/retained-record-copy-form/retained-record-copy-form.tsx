import { Button } from "@weeklyreport/ui/components/ui/button";
import { type JSX, useId, useState } from "react";

import { useTranslations } from "../../../../../../i18n/provider";
import type { Parent, StatusOverviewRecordTarget } from "../../../../../report-sections";
import type { RetainedRecordCopy } from "./retained-record-copy";

interface CopyFormProps {
  readonly copy: RetainedRecordCopy;
  readonly sourceLabel: string;
  readonly sourceReason: string;
  readonly targets: readonly Parent[];
  readonly blockedReason: string | null;
  readonly onOpen: (copy: RetainedRecordCopy, target: StatusOverviewRecordTarget) => boolean;
  readonly onDismiss: () => void;
}

function CopyDestination({
  targets,
  value,
  onChange,
}: {
  readonly targets: readonly Parent[];
  readonly value: string;
  readonly onChange: (value: string) => void;
}) {
  const t = useTranslations("leadRecords");
  const kindLabel = (kind: string) =>
    kind === "product" ? t("overview.retained.kindProduct") : t("overview.retained.kindActivity");
  const id = useId();
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium">
        {t("overview.retained.addTo")}
      </label>
      <select
        id={id}
        name="retained-copy-context"
        autoComplete="off"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="min-h-[var(--touch-target-min)] w-full rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm text-[var(--color-foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]"
      >
        <option value="">{t("overview.retained.chooseTarget")}</option>
        {targets.map((target) => (
          <option key={`${target.kind}:${target.id}`} value={`${target.kind}:${target.id}`}>
            {t("overview.retained.targetOption", {
              name: target.name,
              kind: kindLabel(target.kind),
            })}
          </option>
        ))}
      </select>
      {targets.length === 0 && (
        <p className="text-sm text-[var(--color-muted-foreground)]">
          {t("overview.retained.noTargets")}
        </p>
      )}
    </div>
  );
}

function CopySourceDescription({
  copy,
  sourceLabel,
  sourceReason,
  headingId,
}: Pick<CopyFormProps, "copy" | "sourceLabel" | "sourceReason"> & {
  readonly headingId: string;
}) {
  const t = useTranslations("leadRecords");
  const kind =
    copy.kind === "risk" ? t("overview.retained.kindRisk") : t("overview.retained.kindDecision");
  return (
    <>
      <h2 id={headingId} className="text-base font-semibold text-[var(--color-foreground)]">
        {t("overview.retained.title", { kind })}
      </h2>
      <p className="text-sm text-[var(--color-muted-foreground)]">
        {t("overview.retained.fromReport", { label: sourceLabel })}
      </p>
      <p className="text-sm text-[var(--color-muted-foreground)]">{sourceReason}</p>
      <p className="text-sm whitespace-pre-wrap [overflow-wrap:anywhere]">{copy.input.text}</p>
    </>
  );
}

export function RetainedRecordCopyForm(props: CopyFormProps): JSX.Element {
  const t = useTranslations("leadRecords");
  const copyKind =
    props.copy.kind === "risk"
      ? t("overview.retained.kindRisk")
      : t("overview.retained.kindDecision");
  const { copy, targets, blockedReason, onOpen, onDismiss } = props;
  const headingId = useId();
  const [selected, setSelected] = useState("");
  const [error, setError] = useState<string | null>(null);
  const target = targets.find((candidate) => `${candidate.kind}:${candidate.id}` === selected);
  const open = () => {
    if (blockedReason || !target) return;
    if (
      onOpen(copy, {
        kind: copy.kind,
        unitKind: target.kind,
        unitId: target.id,
      })
    )
      onDismiss();
    else setError(t("overview.retained.contextChanged"));
  };
  return (
    <section
      aria-labelledby={headingId}
      className="space-y-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] p-4"
    >
      <CopySourceDescription
        headingId={headingId}
        copy={copy}
        sourceLabel={props.sourceLabel}
        sourceReason={props.sourceReason}
      />
      <CopyDestination
        targets={targets}
        value={target ? selected : ""}
        onChange={(value) => {
          setSelected(value);
          setError(null);
        }}
      />
      <p className="text-sm text-[var(--color-muted-foreground)]">
        {t("overview.retained.reviewNote")}
      </p>
      {blockedReason && (
        <p role="status" className="text-sm text-[var(--color-muted-foreground)]">
          {blockedReason}
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-[var(--color-destructive)]">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="button" disabled={!!blockedReason || !target} onClick={open}>
          {t("overview.retained.reviewButton", { kind: copyKind })}
        </Button>
        <Button type="button" variant="outline" onClick={onDismiss}>
          {t("overview.retained.dismiss")}
        </Button>
      </div>
    </section>
  );
}
