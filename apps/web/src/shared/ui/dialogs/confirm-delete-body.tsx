"use client";

import { DialogDescription, DialogTitle } from "@weeklyreport/ui/components/ui/dialog";
import type { JSX } from "react";

import { useTranslations } from "../../../i18n/provider";
import { WholeWords } from "../layout/whole-words";

interface ConfirmDeleteBodyProps {
  readonly title: string;
  readonly preview: string;
  readonly subtitle?: string | undefined;
  readonly consequence?: string | undefined;
  readonly reversible: boolean;
  readonly showReversibility: boolean;
  readonly tone: "destructive" | "primary";
}

// Red is kept for what cannot be taken back, so a primary action stays neutral.
const CONSEQUENCE_COLOR = {
  destructive: "text-[var(--color-destructive)]",
  primary: "text-[var(--color-foreground)]",
} as const;

function ReversibilityNote({ reversible }: { readonly reversible: boolean }) {
  const t = useTranslations("leadRecords");
  return (
    <p className="mt-4 text-compact text-[var(--color-muted-foreground)]">
      {reversible ? t("shared.dialogs.reversible") : t("shared.dialogs.irreversible")}
    </p>
  );
}

export function ConfirmDeleteBody(props: ConfirmDeleteBodyProps): JSX.Element {
  const { title, preview, subtitle, consequence, tone } = props;
  return (
    <>
      <DialogTitle asChild>
        <h3>{title}</h3>
      </DialogTitle>

      {/* C5243: every shown risk context belongs to the description, so the
          dialog does not announce a preview that hides the consequence. */}
      <DialogDescription asChild>
        <div>
          <p className="mt-3 break-words rounded-md border border-[var(--color-muted)] bg-[var(--color-surface-hover)] px-3 py-2 text-sm font-medium text-[var(--color-foreground)]">
            <WholeWords text={preview} />
          </p>

          {subtitle && (
            <p className="mt-2 text-compact text-[var(--color-muted-foreground)]">{subtitle}</p>
          )}

          {consequence && (
            <p className={`mt-3 text-compact ${CONSEQUENCE_COLOR[tone]}`}>{consequence}</p>
          )}

          {props.showReversibility ? <ReversibilityNote reversible={props.reversible} /> : null}
        </div>
      </DialogDescription>
    </>
  );
}
