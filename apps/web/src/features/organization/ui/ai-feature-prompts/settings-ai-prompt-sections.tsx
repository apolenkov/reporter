import type {
  AiPromptBundleRead,
  AiPromptContents,
  AiPromptFeatureRead,
} from "@weeklyreport/shared";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { Textarea } from "@weeklyreport/ui/components/ui/forms/controls";
import type { JSX } from "react";

import { type AppTranslator, useTranslations } from "../../../../i18n/provider";

type PromptEditorProps = Readonly<{
  feature: AiPromptFeatureRead;
  instructions: AiPromptContents;
  busy: boolean;
  onChange: (slot: keyof AiPromptContents, value: string) => void;
}>;

function SectionIntro({ title, description }: Readonly<{ title: string; description: string }>) {
  return (
    <div>
      <h4 className="text-sm font-semibold text-[var(--color-foreground)]">{title}</h4>
      <p className="mt-1 text-compact text-[var(--color-muted-foreground)]">{description}</p>
    </div>
  );
}

type SlotEditorProps = Pick<PromptEditorProps, "busy" | "onChange"> &
  Readonly<{ slot: keyof AiPromptContents; displayName: string; value: string }>;

function SlotEditor({ slot, displayName, value, busy, onChange }: SlotEditorProps) {
  const t = useTranslations("adminOrg");
  return (
    <details className="rounded border border-[var(--color-border)] p-3">
      <summary className="cursor-pointer text-sm font-semibold text-[var(--color-foreground)]">
        {displayName}
      </summary>
      <Textarea
        aria-label={t("prompts.textareaAria", { displayName })}
        className="mt-3 min-h-64"
        value={value}
        onChange={(event) => {
          onChange(slot, event.target.value);
        }}
        disabled={busy}
      />
    </details>
  );
}

export function PromptEditor({
  feature,
  instructions,
  busy,
  onChange,
}: PromptEditorProps): JSX.Element {
  const t = useTranslations("adminOrg");
  return (
    <section className="space-y-3 rounded-[var(--radius)] border border-[var(--color-border)] p-4">
      <SectionIntro
        title={t("prompts.sectionTitle")}
        description={t("prompts.sectionDescription")}
      />
      {feature.slots.map(({ slot, displayName }) => (
        <SlotEditor
          key={slot}
          slot={slot}
          displayName={displayName}
          value={instructions[slot]}
          busy={busy}
          onChange={onChange}
        />
      ))}
    </section>
  );
}

type PromptHistoryProps = Readonly<{
  history: readonly AiPromptBundleRead[];
  active: AiPromptBundleRead | null;
  selected: AiPromptBundleRead;
  dirty: boolean;
  onSelect: (bundle: AiPromptBundleRead) => void;
}>;

function lifecycleLabel(
  lifecycle: AiPromptBundleRead["lifecycle"],
  t: AppTranslator<"adminOrg">,
): string {
  switch (lifecycle) {
    case "draft":
      return t("prompts.lifecycle.draft");
    case "validated":
      return t("prompts.lifecycle.validated");
    case "active":
      return t("prompts.lifecycle.active");
    case "superseded":
      return t("prompts.lifecycle.superseded");
    case "failed":
      return t("prompts.lifecycle.failed");
  }
}

const HASH_PREVIEW_LENGTH = 8;

function VersionSummary({
  bundle,
  isActive,
}: Readonly<{ bundle: AiPromptBundleRead; isActive: boolean }>) {
  const t = useTranslations("adminOrg");
  return (
    <>
      <span>
        {t("prompts.versionItem", {
          revision: bundle.revision,
          lifecycle: lifecycleLabel(bundle.lifecycle, t),
        })}
      </span>
      {bundle.servingStatus !== "current" && (
        <span className="ml-2 text-xs font-semibold text-[var(--color-status-at-risk-fg)]">
          {t("prompts.incompatible")}
        </span>
      )}
      <span className="text-xs text-[var(--color-muted-foreground)]">
        {isActive
          ? t("prompts.activeBadge")
          : bundle.effectiveContentHash.slice(0, HASH_PREVIEW_LENGTH)}
      </span>
    </>
  );
}

function VersionButton({
  bundle,
  activeId,
  selectedId,
  onSelect,
}: Readonly<{
  bundle: AiPromptBundleRead;
  activeId: string | undefined;
  selectedId: string;
  onSelect: (bundle: AiPromptBundleRead) => void;
}>) {
  const chosen =
    bundle.id === selectedId
      ? "border-[var(--color-brand-accent)] bg-[var(--color-surface-hover)]"
      : "border-[var(--color-border)]";
  return (
    <Button
      variant="bare"
      type="button"
      className={`flex w-full items-center justify-between rounded border px-3 py-2 text-left text-sm ${chosen}`}
      aria-pressed={bundle.id === selectedId}
      onClick={() => {
        onSelect(bundle);
      }}
    >
      <VersionSummary bundle={bundle} isActive={bundle.id === activeId} />
    </Button>
  );
}

export function PromptHistory({
  history,
  active,
  selected,
  dirty,
  onSelect,
}: PromptHistoryProps): JSX.Element {
  const t = useTranslations("adminOrg");
  const choice = { activeId: active?.id, selectedId: selected.id, onSelect };
  return (
    <section className="space-y-3 rounded-[var(--radius)] border border-[var(--color-border)] p-4">
      <SectionIntro
        title={t("prompts.historyTitle")}
        description={t("prompts.historyDescription")}
      />
      <div className="space-y-2">
        {history.map((bundle) => (
          <VersionButton key={bundle.id} bundle={bundle} {...choice} />
        ))}
      </div>
      {active && selected.id !== active.id && (
        <PromptDiff active={active} selected={selected} dirty={dirty} />
      )}
    </section>
  );
}

function PromptDiff({
  active,
  selected,
  dirty,
}: Readonly<{
  active: AiPromptBundleRead;
  selected: AiPromptBundleRead;
  dirty: boolean;
}>) {
  const t = useTranslations("adminOrg");
  const changedSlots = selected.slots
    .filter(({ slot }) => active.promptContents[slot] !== selected.promptContents[slot])
    .map(({ slot }) => slot);
  const sameBehavior = changedSlots.length === 0;

  return (
    <div
      className="rounded bg-[var(--color-surface-hover)] p-3 text-compact text-[var(--color-muted-foreground)]"
      data-testid="ai-prompt-diff"
    >
      {dirty && t("prompts.diffUnsavedPrefix")}
      {t("prompts.diffChangedSlots", { slots: changedSlots.join(", ") || t("prompts.diffNone") })}
      {sameBehavior && t("prompts.diffSameBehavior")}
    </div>
  );
}
