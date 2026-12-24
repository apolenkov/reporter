import { Button } from "@weeklyreport/ui/components/ui/button";
import { Select } from "@weeklyreport/ui/components/ui/forms/controls";
import { Field } from "@weeklyreport/ui/components/ui/forms/field";
import { type JSX, useId, useState } from "react";

import { type AppTranslator, useTranslations } from "../../../../../../i18n/provider";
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

interface CopyDestinationProps {
  readonly targets: readonly Parent[];
  readonly value: string;
  readonly onChange: (value: string) => void;
}

function CopyTargetOptions({ targets }: Pick<CopyDestinationProps, "targets">) {
  const t = useTranslations("leadRecords");
  const kindLabel = (kind: string) =>
    kind === "product" ? t("overview.retained.kindProduct") : t("overview.retained.kindActivity");
  return (
    <>
      <option value="">{t("overview.retained.chooseTarget")}</option>
      {targets.map((target) => (
        <option key={`${target.kind}:${target.id}`} value={`${target.kind}:${target.id}`}>
          {t("overview.retained.targetOption", {
            name: target.name,
            kind: kindLabel(target.kind),
          })}
        </option>
      ))}
    </>
  );
}

function CopyDestination({ targets, value, onChange }: CopyDestinationProps) {
  const t = useTranslations("leadRecords");
  const id = useId();
  return (
    <Field
      id={id}
      label={t("overview.retained.addTo")}
      hint={
        targets.length === 0 ? (
          <span className="text-sm">{t("overview.retained.noTargets")}</span>
        ) : undefined
      }
    >
      <Select
        id={id}
        name="retained-copy-context"
        autoComplete="off"
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
        }}
      >
        <CopyTargetOptions targets={targets} />
      </Select>
    </Field>
  );
}

function copyKindLabel(kind: RetainedRecordCopy["kind"], t: AppTranslator<"leadRecords">): string {
  return kind === "risk" ? t("overview.retained.kindRisk") : t("overview.retained.kindDecision");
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
  const kind = copyKindLabel(copy.kind, t);
  return (
    <>
      <h2 id={headingId} className="text-base font-semibold text-[var(--color-foreground)]">
        {t("overview.retained.title", { kind })}
      </h2>
      <p className="text-sm text-[var(--color-muted-foreground)]">
        {t("overview.retained.fromReport", { label: sourceLabel })}
      </p>
      <p className="text-sm text-[var(--color-muted-foreground)]">{sourceReason}</p>
      <p className="text-sm whitespace-pre-wrap [overflow-wrap:anywhere] hyphens-auto">
        {copy.input.text}
      </p>
    </>
  );
}

function useCopyTarget({ copy, targets, blockedReason, onOpen, onDismiss }: CopyFormProps) {
  const t = useTranslations("leadRecords");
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
  const select = (value: string) => {
    setSelected(value);
    setError(null);
  };
  return { value: target ? selected : "", target, error, open, select };
}

function CopyFormNotices({
  blockedReason,
  error,
}: Pick<CopyFormProps, "blockedReason"> & { readonly error: string | null }) {
  return (
    <>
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
    </>
  );
}

function CopyFormActions({
  disabled,
  kind,
  onOpen,
  onDismiss,
}: {
  readonly disabled: boolean;
  readonly kind: RetainedRecordCopy["kind"];
  readonly onOpen: () => void;
  readonly onDismiss: () => void;
}) {
  const t = useTranslations("leadRecords");
  return (
    <div className="flex flex-wrap gap-2">
      <Button type="button" disabled={disabled} onClick={onOpen}>
        {t("overview.retained.reviewButton", { kind: copyKindLabel(kind, t) })}
      </Button>
      <Button type="button" variant="outline" onClick={onDismiss}>
        {t("overview.retained.dismiss")}
      </Button>
    </div>
  );
}

export function RetainedRecordCopyForm(props: CopyFormProps): JSX.Element {
  const t = useTranslations("leadRecords");
  const { copy, targets, blockedReason, onDismiss } = props;
  const headingId = useId();
  const { value, target, error, open, select } = useCopyTarget(props);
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
      <CopyDestination targets={targets} value={value} onChange={select} />
      <p className="text-sm text-[var(--color-muted-foreground)]">
        {t("overview.retained.reviewNote")}
      </p>
      <CopyFormNotices blockedReason={blockedReason} error={error} />
      <CopyFormActions
        disabled={!!blockedReason || !target}
        kind={copy.kind}
        onOpen={open}
        onDismiss={onDismiss}
      />
    </section>
  );
}
