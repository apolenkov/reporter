import type { ReportSectionReadModel } from "@weeklyreport/shared";

import type { AppLocale } from "../../../../i18n/config";
import { createTranslatorFor } from "../../../../i18n/translate";
import { formatDateWithYear } from "../../../../shared/lib/format/format-date";
import {
  stageDisplayList,
  stageDisplayName,
} from "../../../../shared/lib/format/stage/stage-label";
import type { UnsavedEdit } from "../../model/autosave/unsaved-edits/unsaved-edit";
import type { UnsavedEditEntry } from "../../model/autosave/unsaved-edits/use-unsaved-edits";
import { trafficToStageStatus } from "../../model/status-overview-next-step/traffic-light";

/** What a person reads about one edit, on screen and in the clipboard. */
export interface UnsavedEditText {
  readonly heading: string;
  // The record's own text; an edited one is the text the author typed.
  readonly text: string | null;
  readonly details: readonly (readonly [label: string, value: string])[];
}

interface Labels {
  readonly locale: AppLocale;
  readonly section: ReportSectionReadModel;
  readonly t: ReturnType<typeof createTranslatorFor<"leadShell">>;
  readonly common: ReturnType<typeof createTranslatorFor<"common">>;
}

type Details = UnsavedEditText["details"];
type EditOf<K extends UnsavedEdit["kind"]> = Extract<UnsavedEdit, { readonly kind: K }>;

function parentName(
  section: ReportSectionReadModel,
  row: { readonly activityId?: string | null | undefined },
  productId: string | null | undefined,
): string | null {
  if (row.activityId)
    return (
      section.activities.find((activity) => activity.activityId === row.activityId)?.activityName ??
      null
    );
  return (
    [...section.projects, ...section.referencedProjects].find(
      (project) => project.projectId === productId,
    )?.projectName ?? null
  );
}

function progressLabel(
  status: ReportSectionReadModel["items"][number]["workflowStatus"],
  { common }: Labels,
): string {
  const labels = {
    planned: common("progress.planned"),
    in_progress: common("progress.inProgress"),
    paused: common("progress.paused"),
    postponed: common("progress.postponed"),
    done: common("progress.done"),
  } as const;
  return labels[status];
}

const trafficLabel = (
  status: Parameters<typeof trafficToStageStatus>[0],
  { common }: Labels,
): string => common(`statusLabels.${trafficToStageStatus(status)}.screen`);

const orEmpty = (value: string | null | undefined, { t }: Labels): string =>
  value?.trim() ? value : t("unsavedEdits.empty");

const day = (value: Date | null | undefined, labels: Labels): string =>
  orEmpty(value && formatDateWithYear(new Date(value), labels.locale), labels);

// One line per changed field; a field outside `fields` was not an edit.
function changedDetails<T>(
  fields: Partial<T>,
  lines: readonly (readonly [field: keyof T, label: string, value: () => string])[],
): Details {
  return lines.flatMap(([field, label, value]) =>
    Object.hasOwn(fields, field) ? [[label, value()] as const] : [],
  );
}

function parentLines(
  row: {
    readonly activityId?: string | null | undefined;
    readonly stageNames: readonly string[];
  },
  productId: string | null | undefined,
  labels: Labels,
): readonly (readonly ["activityId" | "stageNames", string, () => string])[] {
  return [
    [
      "activityId",
      labels.t("unsavedEdits.fields.parent"),
      () => orEmpty(parentName(labels.section, row, productId), labels),
    ],
    [
      "stageNames",
      labels.t("unsavedEdits.fields.stages"),
      () => orEmpty(stageDisplayList(row.stageNames, labels.locale), labels),
    ],
  ];
}

function itemDetails({ change: { local, fields } }: EditOf<"item">, labels: Labels): Details {
  const { t, common } = labels;
  return [
    ...changedDetails(fields, [
      ["type", t("unsavedEdits.fields.type"), () => common(`weekTabs.${local.type}`)],
      ...parentLines(local, local.projectId, labels),
      [
        "workflowStatus",
        t("unsavedEdits.fields.status"),
        () => progressLabel(local.workflowStatus, labels),
      ],
    ]),
    ...(Object.hasOwn(fields, "pausedReason") && local.pausedReason
      ? [[t("unsavedEdits.fields.pausedReason"), local.pausedReason] as const]
      : []),
    ...changedDetails(fields, [
      [
        "nextStepText",
        t("unsavedEdits.fields.nextStep"),
        () => orEmpty(local.nextStepText, labels),
      ],
      [
        "priorityRank",
        t("unsavedEdits.fields.order"),
        () => orEmpty(local.priorityRank?.toString(), labels),
      ],
    ]),
  ];
}

function riskDetails({ change: { local, fields } }: EditOf<"risk">, labels: Labels): Details {
  const { t, common } = labels;
  return changedDetails(fields, [
    ["impact", t("unsavedEdits.fields.impact"), () => orEmpty(local.impact, labels)],
    ["mitigation", t("unsavedEdits.fields.mitigation"), () => orEmpty(local.mitigation, labels)],
    [
      "severity",
      t("unsavedEdits.fields.severity"),
      () => common(`statusLabels.${local.severity}.screen`),
    ],
    ...parentLines(local, local.projectId, labels),
  ]);
}

function decisionDetails(
  { change: { local, fields } }: EditOf<"decision">,
  labels: Labels,
): Details {
  const { t } = labels;
  return changedDetails(fields, [
    ["impact", t("unsavedEdits.fields.impact"), () => orEmpty(local.impact, labels)],
    ["deadline", t("unsavedEdits.fields.deadline"), () => day(local.deadline, labels)],
    ["resolvedAt", t("unsavedEdits.fields.resolvedAt"), () => day(local.resolvedAt, labels)],
    ...parentLines(local, local.productId, labels),
  ]);
}

function activityDetails(
  { change: { local, fields } }: EditOf<"activity">,
  labels: Labels,
): Details {
  const { t } = labels;
  return changedDetails(fields, [
    ["status", t("unsavedEdits.fields.status"), () => trafficLabel(local.status, labels)],
    ["titleOverride", t("unsavedEdits.fields.title"), () => orEmpty(local.titleOverride, labels)],
    ["note", t("unsavedEdits.fields.note"), () => orEmpty(local.note, labels)],
  ]);
}

function stageDetails(edit: EditOf<"product">, labels: Labels): Details {
  return edit.stages.map((stage) => [
    labels.t("unsavedEdits.fields.stage", {
      stage: stageDisplayName(stage.stageName, labels.locale),
    }),
    trafficLabel(stage.status ?? null, labels),
  ]);
}

function recordName(edit: UnsavedEdit, section: ReportSectionReadModel): string | null {
  switch (edit.kind) {
    case "product":
      return edit.product.projectName;
    case "activity":
      return edit.change.local.activityName;
    case "decision":
      return parentName(section, edit.change.local, edit.change.local.productId);
    case "item":
    case "risk":
      return parentName(section, edit.change.local, edit.change.local.projectId);
  }
}

function recordText(edit: UnsavedEdit, { t }: Labels): string | null {
  if (edit.kind === "product" || edit.kind === "activity") return null;
  const text = edit.kind === "risk" ? edit.change.local.risk : edit.change.local.text;
  return text.trim() ? text : t("unsavedEdits.noText");
}

function recordDetails(edit: UnsavedEdit, labels: Labels): Details {
  switch (edit.kind) {
    case "product":
      return stageDetails(edit, labels);
    case "activity":
      return activityDetails(edit, labels);
    case "item":
      return itemDetails(edit, labels);
    case "risk":
      return riskDetails(edit, labels);
    case "decision":
      return decisionDetails(edit, labels);
  }
}

export function describeUnsavedEdit(
  { edit, origin }: UnsavedEditEntry,
  section: ReportSectionReadModel,
  locale: AppLocale,
): UnsavedEditText {
  const labels: Labels = {
    locale,
    section,
    t: createTranslatorFor(locale, "leadShell"),
    common: createTranslatorFor(locale, "common"),
  };
  return {
    heading: [
      labels.t(`unsavedEdits.kinds.${edit.kind}`),
      recordName(edit, section),
      origin === "changed" ? null : labels.t(`unsavedEdits.origins.${origin}`),
    ]
      .filter((part) => part !== null)
      .join(" · "),
    text: recordText(edit, labels),
    details: recordDetails(edit, labels),
  };
}

export function unsavedEditClipboardText({ heading, text, details }: UnsavedEditText): string {
  return [
    heading,
    ...(text === null ? [] : [text]),
    ...details.map(([label, value]) => `${label}: ${value}`),
  ].join("\n");
}
