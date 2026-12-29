"use client";

import { SAFE_TEXT_MAX_LENGTH, safeText } from "@weeklyreport/shared";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { Input } from "@weeklyreport/ui/components/ui/forms/controls";
import {
  type JSX,
  type KeyboardEvent,
  type RefObject,
  type SubmitEvent,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";

import { type AppTranslator, useTranslations } from "../../../../i18n/provider";
import { usePhone } from "../../../../shared/hooks/viewport/use-phone";
import { cursorIsFree } from "../../../../shared/lib/keyboard/cursor-is-free";
import { OverviewRecordContext } from "../overview-record-context/overview-record-context";

interface ReasonActionsProps {
  readonly busy: boolean;
  readonly onCancel: () => void;
  readonly onKeyDown: (event: KeyboardEvent) => void;
}

function ReasonActions(props: ReasonActionsProps) {
  const { busy, onCancel, onKeyDown } = props;
  const t = useTranslations("leadOverview");
  const tc = useTranslations("common");
  const phone = usePhone();
  const action = { className: phone ? "w-full" : undefined, size: "touch", onKeyDown } as const;
  return (
    <>
      <Button
        type="submit"
        variant={phone ? "default" : "ghost"}
        {...action}
        busy={busy}
        pendingLabel={t("sh.sv2")}
      >
        {tc("actions.save")}
      </Button>
      <Button type="button" variant="ghost" {...action} disabled={busy} onClick={onCancel}>
        {tc("actions.cancel")}
      </Button>
    </>
  );
}

function reasonError(
  reason: string,
  message: string | undefined,
  t: AppTranslator<"leadOverview">,
): string {
  return reason.trim() === "" ? t("rsn.e") : (message ?? t("rsn.v"));
}

interface ReasonRowProps {
  readonly label: string;
  readonly placeholder: string;
  readonly busy: boolean;
  readonly error: string | null;
  readonly onSubmit: (reason: string) => void;
  readonly onCancel: (value?: string) => void;
}

function usePendingReason(
  errorId: string,
  input: RefObject<HTMLInputElement | null>,
  reason: string,
) {
  const t = useTranslations("leadOverview");
  const { onReasonDraft } = useContext(OverviewRecordContext);
  useEffect(() => {
    if (!reason.trim()) return;
    onReasonDraft?.(errorId, {
      label: t("rsn.u", { reason }),
      overviewFocus: `${errorId}-field`,
    });
    return () => onReasonDraft?.(errorId, null);
  }, [errorId, onReasonDraft, reason, input, t]);
}

// Takes focus when it opens, after the menu that opened it has closed, and again
// once a write ends, unless the lead has moved on to another field meanwhile.
export function useFocusWhenIdle(target: RefObject<HTMLElement | null>, busy: boolean): void {
  const origin = useRef<Element | null | undefined>(undefined);
  useEffect(() => {
    if (busy) {
      origin.current = document.activeElement;
      return;
    }
    const focus = () => {
      if (origin.current === undefined || cursorIsFree(origin.current)) target.current?.focus();
    };
    focus();
    const frame = requestAnimationFrame(focus);
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [busy, target]);
}

function ReasonMessage({ id, message }: { readonly id: string; readonly message: string | null }) {
  return message === null ? null : (
    <p id={id} role="alert" className="text-compact text-[var(--color-destructive)]">
      {message}
    </p>
  );
}

interface ReasonInputProps {
  readonly errorId: string;
  readonly inputRef: RefObject<HTMLInputElement | null>;
  readonly value: string;
  readonly message: string | null;
  readonly busy: boolean;
  readonly label: string;
  readonly placeholder: string;
  readonly onChange: (next: string) => void;
  readonly onKeyDown: (event: KeyboardEvent) => void;
}

function ReasonInput({ inputRef, ...props }: ReasonInputProps) {
  const { errorId, message } = props;
  return (
    <Input
      ref={inputRef}
      id={`${errorId}-field`}
      type="text"
      name="status-reason"
      autoComplete="off"
      value={props.value}
      maxLength={SAFE_TEXT_MAX_LENGTH}
      disabled={props.busy}
      aria-label={props.label}
      aria-invalid={message !== null}
      aria-describedby={message === null ? undefined : errorId}
      placeholder={props.placeholder}
      onChange={(event) => {
        props.onChange(event.target.value);
      }}
      onKeyDown={props.onKeyDown}
      className="basis-full"
    />
  );
}

function useReasonDraft({ busy, onSubmit }: Pick<ReasonRowProps, "busy" | "onSubmit">) {
  const t = useTranslations("leadOverview");
  const [reason, setReason] = useState("");
  const [invalid, setInvalid] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  useFocusWhenIdle(input, busy);
  const errorId = useId();
  usePendingReason(errorId, input, reason);
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    if (busy) return;
    const parsed = safeText().safeParse(reason);
    if (!parsed.success) {
      setInvalid(reasonError(reason, parsed.error.issues[0]?.message, t));
      input.current?.focus();
      return;
    }
    onSubmit(parsed.data);
  };
  const edit = (next: string) => {
    setReason(next);
    setInvalid(null);
  };
  return { reason, invalid, input, errorId, submit, edit };
}

interface ReasonControlsProps extends ReasonInputProps {
  readonly onCancel: () => void;
}

function ReasonControls({ onCancel, ...input }: ReasonControlsProps) {
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      <ReasonInput {...input} />
      <ReasonActions busy={input.busy} onCancel={onCancel} onKeyDown={input.onKeyDown} />
    </div>
  );
}

function cancelOnEscape(
  event: KeyboardEvent,
  { busy, cancel }: { readonly busy: boolean; readonly cancel: () => void },
): void {
  if (event.key !== "Escape" || busy) return;
  event.preventDefault();
  event.stopPropagation();
  cancel();
}

export function ReasonRow(props: ReasonRowProps): JSX.Element {
  const { label, placeholder, busy, error, onSubmit, onCancel } = props;
  const { reason, invalid, input, errorId, submit, edit } = useReasonDraft({ busy, onSubmit });
  const message = invalid ?? error;
  const cancel = () => {
    onCancel(reason);
  };
  const cancelKey = (event: KeyboardEvent) => {
    cancelOnEscape(event, { busy, cancel });
  };
  return (
    <form
      onSubmit={submit}
      aria-busy={busy}
      className="flex min-w-0 flex-col gap-2"
      data-testid="overview-status-reason"
    >
      <ReasonControls
        {...{ errorId, message, busy, label, placeholder }}
        inputRef={input}
        value={reason}
        onChange={edit}
        onKeyDown={cancelKey}
        onCancel={cancel}
      />
      <ReasonMessage id={errorId} message={message} />
    </form>
  );
}
