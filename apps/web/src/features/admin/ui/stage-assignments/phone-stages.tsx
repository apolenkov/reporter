"use client";

import { shortName } from "@weeklyreport/shared";
import { Button } from "@weeklyreport/ui/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@weeklyreport/ui/components/ui/dialog";
import { type JSX, type ReactNode, type RefObject, useEffect, useId, useRef } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { assigneeName, type ChoiceProps, PhoneStage } from "./stage-choice";
import { type SaveEdit, usePhoneEdits } from "./use-phone-edits";

export interface Choices {
  readonly save: SaveEdit;
  readonly rows: readonly ChoiceProps[];
  readonly names: readonly string[];
  readonly projectName: string;
  readonly busy: boolean;
  readonly refusal: ReactNode;
}

function Summary({ rows }: Pick<Choices, "rows">) {
  const t = useTranslations("adminCore");
  const active = rows.filter(({ choice }) => choice.checked);
  if (active.length === 0) return <p className="py-2 text-sm">{t("products.stages.none")}</p>;
  return (
    <>
      {active.map(({ choice, leads }) => (
        <div
          key={choice.id}
          className="flex min-h-9 flex-wrap items-center justify-between gap-x-1 py-1 text-sm"
        >
          <span>{choice.label}</span>
          {choice.assignment ? (
            <span>{assigneeName(choice.assignment, leads)}</span>
          ) : (
            <span className="rounded-md bg-[var(--color-status-at-risk-bg)] px-1 py-1 font-medium text-[var(--color-status-at-risk-fg)]">
              {t("products.stages.missing")}
            </span>
          )}
        </div>
      ))}
    </>
  );
}

interface PanelProps extends Choices {
  readonly close: () => void;
  readonly trigger: RefObject<HTMLButtonElement | null>;
}

interface FooterProps extends Pick<PanelProps, "names" | "busy" | "close"> {
  readonly disputed: readonly string[];
  readonly hintId: string;
}

const FOOTER_HINT = "text-center text-sm text-[var(--color-status-at-risk-fg)]";

function Footer({ names, disputed, busy, close, hintId }: FooterProps) {
  const t = useTranslations("adminCore");
  return (
    <DialogFooter className="flex-col px-4 [:root:has(agentation-toolbar)_&]:pr-18">
      {disputed.length > 0 && (
        <p role="status" className={FOOTER_HINT}>
          {t("products.stages.undecided", { names: disputed.join(", ") })}
        </p>
      )}
      {names.length > 0 && (
        <p id={hintId} role="status" className={FOOTER_HINT}>
          {t("products.stages.choose", { names: names.join(", ") })}
        </p>
      )}
      <Button type="button" className="w-full rounded-lg" disabled={busy} onClick={close}>
        {t("products.stages.done")}
      </Button>
    </DialogFooter>
  );
}

type PhoneField = ReturnType<typeof usePhoneEdits>["fields"][number];

interface PhoneRowProps {
  readonly field: PhoneField;
  readonly busy: boolean;
}

function Dispute({ field, busy }: PhoneRowProps) {
  const t = useTranslations("adminCore");
  const { choice, leads, dispute } = field;
  if (!dispute) return null;
  const lead = leads.find(({ id }) => id === choice.selected);
  const name = choice.assignment
    ? assigneeName(choice.assignment, leads)
    : t("products.stages.notNeeded");
  const decidable = !choice.checked || lead !== undefined;
  return (
    <div role="alert" className="space-y-2 py-2 text-sm">
      <p>{t("products.stages.current", { name })}</p>
      <div className="flex flex-wrap gap-2">
        {decidable && (
          <Button type="button" variant="outline" disabled={busy} onClick={dispute.retry}>
            {choice.checked && lead
              ? t("products.stages.assignRefused", { name: shortName(lead) })
              : t("products.stages.removeRefused")}
          </Button>
        )}
        <Button type="button" variant="outline" disabled={busy} onClick={dispute.keep}>
          {t("products.stages.keepCurrent")}
        </Button>
      </div>
    </div>
  );
}

function PhoneRow({ field, busy, hintId }: PhoneRowProps & { readonly hintId: string }) {
  return (
    <div>
      <PhoneStage {...field} disabled={busy} hintId={hintId} />
      <Dispute field={field} busy={busy} />
    </div>
  );
}

function usePendingTitle(pending: boolean) {
  // A pending save disables every action, including the focused button.
  const titleRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (pending) titleRef.current?.focus({ preventScroll: true });
  }, [pending]);
  return titleRef;
}

function Panel({ rows, busy, projectName, close, save, trigger }: PanelProps) {
  const { fields, saving, submit, ...hints } = usePhoneEdits(rows, save, close);
  const t = useTranslations("adminCore");
  const hintId = useId();
  const pending = busy || saving;
  const titleRef = usePendingTitle(pending);
  return (
    <DialogContent
      pending={pending}
      restoreFocusRef={trigger}
      className="h-dvh max-h-dvh w-full max-w-full rounded-none border-0 sm:max-w-full"
    >
      <DialogHeader className="pl-4 pr-14">
        <DialogTitle ref={titleRef} tabIndex={-1}>
          {t("products.stages.title")}
        </DialogTitle>
        <DialogDescription>{projectName}</DialogDescription>
      </DialogHeader>
      <DialogBody className="px-3 py-0">
        {fields.map((row) => (
          <PhoneRow key={row.choice.id} field={row} busy={pending} hintId={hintId} />
        ))}
      </DialogBody>
      <Footer {...hints} busy={pending} close={submit} hintId={hintId} />
    </DialogContent>
  );
}

interface PhoneStagesProps extends Choices {
  readonly open: boolean;
  readonly setOpen: (open: boolean) => void;
}

export function PhoneStages({ open, setOpen, ...props }: PhoneStagesProps): JSX.Element {
  const t = useTranslations("adminCore");
  const trigger = useRef<HTMLButtonElement>(null);
  const close = () => {
    setOpen(false);
  };
  const show = () => {
    setOpen(true);
  };
  return (
    <div className="space-y-2 pt-2">
      <Summary rows={props.rows} />
      <Button type="button" ref={trigger} onClick={show} className="w-full rounded-lg">
        {t("products.stages.edit")}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        {open && <Panel {...props} close={close} trigger={trigger} />}
      </Dialog>
    </div>
  );
}
