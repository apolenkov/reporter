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

export function PromptEditor({
  feature,
  instructions,
  busy,
  onChange,
}: PromptEditorProps): JSX.Element {
  const t = useTranslations("adminOrg");
  return (
    <section className="space-y-3 rounded-[var(--radius)] border border-[var(--color-border)] p-4">
      <div>
        <h4 className="text-sm font-semibold text-[var(--color-foreground)]">
          {t("prompts.sectionTitle")}
        </h4>
        <p className="mt-1 text-compact text-[var(--color-muted-foreground)]">
          {t("prompts.sectionDescription")}
        </p>
      </div>
      {feature.slots.map(({ slot, displayName }) => (
        <details key={slot} className="rounded border border-[var(--color-border)] p-3">
          <summary className="cursor-pointer text-sm font-semibold text-[var(--color-foreground)]">
            {displayName}
          </summary>
          <Textarea
            aria-label={t("prompts.textareaAria", { displayName })}
            className="mt-3 min-h-64"
            value={instructions[slot]}
            onChange={(event) => {
              onChange(slot, event.target.value);
            }}
            disabled={busy}
          />
        </details>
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

export function PromptHistory({
  history,
  active,
  selected,
  dirty,
  onSelect,
}: PromptHistoryProps): JSX.Element {
  const t = useTranslations("adminOrg");
  return (
    <section className="space-y-3 rounded-[var(--radius)] border border-[var(--color-border)] p-4">
      <div>
        <h4 className="text-sm font-semibold text-[var(--color-foreground)]">
          {t("prompts.historyTitle")}
        </h4>
        <p className="mt-1 text-compact text-[var(--color-muted-foreground)]">
          {t("prompts.historyDescription")}
        </p>
      </div>
      <div className="space-y-2">
        {history.map((bundle) => (
          <Button
            key={bundle.id}
            variant="bare"
            type="button"
            className={`flex w-full items-center justify-between rounded border px-3 py-2 text-left text-sm ${bundle.id === selected.id ? "border-[var(--color-brand-accent)] bg-[var(--color-surface-hover)]" : "border-[var(--color-border)]"}`}
            aria-pressed={bundle.id === selected.id}
            onClick={() => {
              onSelect(bundle);
            }}
          >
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
              {bundle.id === active?.id
                ? t("prompts.activeBadge")
                : bundle.effectiveContentHash.slice(0, HASH_PREVIEW_LENGTH)}
            </span>
          </Button>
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
