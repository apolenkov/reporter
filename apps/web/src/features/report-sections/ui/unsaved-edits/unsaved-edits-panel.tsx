"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import { type JSX, type RefObject, useId, useRef } from "react";
import { toast } from "sonner";

import { type AppTranslator, useAppLocale, useTranslations } from "../../../../i18n/provider";
import type {
  UnsavedEditEntry,
  UnsavedEditsHandle,
} from "../../model/autosave/unsaved-edits/use-unsaved-edits";
import { useInlineEditUnloadGuard } from "../status-overview/use-inline-edit-unload-guard";
import {
  describeUnsavedEdit,
  unsavedEditClipboardText,
  type UnsavedEditText,
} from "./describe-unsaved-edit";

// Comfortable to tap on a phone, compact beside a mouse.
const BUTTON_CLASS = "min-h-[var(--touch-target-min)] sm:min-h-0";

async function copyEdit(text: UnsavedEditText, t: AppTranslator<"leadShell">): Promise<void> {
  try {
    await navigator.clipboard.writeText(unsavedEditClipboardText(text));
    toast.success(t("unsavedEdits.copied"));
  } catch {
    toast.error(t("unsavedEdits.copyFailed"));
  }
}

function EditDetails({ details }: { readonly details: UnsavedEditText["details"] }) {
  return details.length > 0 ? (
    <dl className="mt-1.5 space-y-0.5 text-compact text-[var(--color-muted-foreground)]">
      {details.map(([label, value]) => (
        <div key={label} className="flex gap-1.5">
          <dt className="shrink-0">{label}:</dt>
          <dd className="min-w-0 break-words whitespace-pre-wrap">{value}</dd>
        </div>
      ))}
    </dl>
  ) : null;
}

function EditSummary({
  text,
  refused,
}: {
  readonly text: UnsavedEditText;
  readonly refused: boolean;
}) {
  const t = useTranslations("leadShell");
  return (
    <div className="min-w-0">
      <p className="text-xs font-semibold text-[var(--color-muted-foreground)]">{text.heading}</p>
      {text.text !== null && (
        <p className="mt-0.5 text-sm break-words whitespace-pre-wrap text-[var(--color-foreground)]">
          {text.text}
        </p>
      )}
      <EditDetails details={text.details} />
      {refused && (
        <p className="mt-1.5 text-compact text-[var(--color-foreground)]">
          {t("unsavedEdits.cannotRestore")}
        </p>
      )}
    </div>
  );
}

interface EditActionsProps {
  readonly text: UnsavedEditText;
  readonly canRestore: boolean;
  readonly onRestore: () => void;
}

function EditActions({ text, canRestore, onRestore }: EditActionsProps) {
  const t = useTranslations("leadShell");
  const name = text.text ?? text.heading;
  return (
    <div className="flex flex-wrap gap-2">
      <Button
        type="button"
        size="sm"
        variant="outline"
        className={BUTTON_CLASS}
        aria-label={t("unsavedEdits.copyAria", { name })}
        onClick={() => void copyEdit(text, t)}
      >
        {t("unsavedEdits.copy")}
      </Button>
      {canRestore && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          className={BUTTON_CLASS}
          aria-label={t("unsavedEdits.restoreAria", { name })}
          onClick={onRestore}
        >
          {t("unsavedEdits.restore")}
        </Button>
      )}
    </div>
  );
}

function EditRow({
  text,
  entry,
  explainRefusal,
  onRestore,
}: {
  readonly text: UnsavedEditText;
  readonly entry: UnsavedEditEntry;
  readonly explainRefusal: boolean;
  readonly onRestore: () => void;
}) {
  return (
    <li className="grid gap-3 border-t border-[var(--color-border-subtle)] py-3 first:border-t-0 first:pt-0">
      <EditSummary text={text} refused={explainRefusal && !entry.canRestore} />
      <EditActions text={text} canRestore={entry.canRestore} onRestore={onRestore} />
    </li>
  );
}

const RELOAD_TEXT = {
  done: "unsavedEdits.loaded",
  pending: "unsavedEdits.loading",
  failed: "unsavedEdits.failed",
} as const;

interface PanelPartProps {
  readonly unsaved: UnsavedEditsHandle;
}

function EditList({
  unsaved,
  titleRef,
}: PanelPartProps & { readonly titleRef: RefObject<HTMLHeadingElement | null> }) {
  const locale = useAppLocale();
  return (
    <ul>
      {unsaved.entries.map((entry) => (
        <EditRow
          key={entry.edit.key}
          text={describeUnsavedEdit(entry, unsaved.section, locale)}
          entry={entry}
          explainRefusal={unsaved.reload === "done"}
          onRestore={() => {
            // The pressed button leaves with its row; focus stays in the list.
            titleRef.current?.focus();
            unsaved.restore(entry.edit);
          }}
        />
      ))}
    </ul>
  );
}

function PanelActions({ unsaved }: PanelPartProps) {
  const t = useTranslations("leadShell");
  return (
    <div className="flex flex-wrap gap-2">
      {unsaved.reload === "failed" && (
        <Button type="button" size="sm" className={BUTTON_CLASS} onClick={unsaved.loadAgain}>
          {t("unsavedEdits.loadAgain")}
        </Button>
      )}
      <Button
        type="button"
        size="sm"
        variant="ghost"
        className={BUTTON_CLASS}
        onClick={unsaved.close}
      >
        {t("unsavedEdits.close")}
      </Button>
    </div>
  );
}

function PanelIntro({
  unsaved,
  titleId,
  titleRef,
}: PanelPartProps & {
  readonly titleId: string;
  readonly titleRef: RefObject<HTMLHeadingElement | null>;
}) {
  const t = useTranslations("leadShell");
  return (
    <>
      <h2
        id={titleId}
        ref={titleRef}
        tabIndex={-1}
        className="text-sm font-semibold text-[var(--color-foreground)]"
      >
        {t("unsavedEdits.title", { count: unsaved.entries.length })}
      </h2>
      <p role="alert" className="text-sm text-[var(--color-foreground)]">
        {t(RELOAD_TEXT[unsaved.reload])}
      </p>
    </>
  );
}

/** The author's edits that a newer version of the section replaced. */
export function UnsavedEditsPanel({ unsaved }: PanelPartProps): JSX.Element {
  const t = useTranslations("leadShell");
  const titleId = useId();
  const titleRef = useRef<HTMLHeadingElement>(null);
  // The list lives in memory only, so leaving the page would drop it silently.
  // Another view of the same report keeps it.
  const leaveDialog = useInlineEditUnloadGuard(unsaved.entries.length > 0, {
    keptOnPage: true,
    description: t("unsavedEdits.leaveDescription"),
  });
  return (
    <section
      aria-labelledby={titleId}
      className="space-y-3 rounded-[var(--radius)] border border-[var(--color-status-at-risk-border)] bg-[var(--color-card)] p-4"
    >
      <PanelIntro unsaved={unsaved} titleId={titleId} titleRef={titleRef} />
      <EditList unsaved={unsaved} titleRef={titleRef} />
      <PanelActions unsaved={unsaved} />
      {leaveDialog}
    </section>
  );
}
