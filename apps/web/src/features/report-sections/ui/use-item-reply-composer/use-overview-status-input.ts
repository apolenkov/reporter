"use client";

import type { ItemWorkflowStatus } from "@weeklyreport/shared";
import { type RefObject, useEffect, useRef, useState } from "react";

import { type AppTranslator, useTranslations } from "../../../../i18n/provider";
import { getClientErrorDetails } from "../../../../shared/lib/errors/client-error-reporting";
import { mutationErrorMessage } from "../../../../shared/lib/errors/mutation-error-message";
import { statusInputKind } from "../../model/item-status/item-status";
import type { ItemStatusInput } from "../../model/lead-actions/lead-item-status-patch";
import type { StatusOverviewItem } from "../../model/status-overview-next-step/status-overview";
import type { ActionProps } from "../status-overview-inline-item-editor/status-overview-item-actions";
import type { SetStatusOptions } from "../status-overview-inline-item-editor/status-overview-item-handlers";

function useStatusFocusReturn() {
  const mounted = useRef(true);
  const frame = useRef<number | null>(null);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (frame.current !== null) cancelAnimationFrame(frame.current);
    };
  }, []);
  const returnFocus = (key: string | undefined) => {
    frame.current = requestAnimationFrame(() => {
      if (!mounted.current) return;
      const controls = [
        ...document.querySelectorAll<HTMLButtonElement>("[data-overview-focus]"),
      ].filter((button) => !button.disabled && !button.closest("[hidden], [inert]"));
      const identity = key?.slice(key.lastIndexOf(":") + 1);
      const target =
        controls.find((button) => button.dataset.overviewFocus === key) ??
        controls.find(
          (button) =>
            identity !== undefined && button.dataset.overviewFocus?.endsWith(`:${identity}`),
        );
      target?.focus();
    });
  };
  return { mounted, returnFocus };
}

// A fallback failure keeps its dictionary key so a language switch retranslates
// the visible error along with the open form; a message the server wrote for people stays verbatim.
type StatusError =
  { readonly kind: "fallback" } | { readonly kind: "message"; readonly text: string };

function errorFromThrown(error: unknown): StatusError {
  if (getClientErrorDetails(error).isUnreachable) return { kind: "fallback" };
  return errorFromResult(mutationErrorMessage(error, ""));
}

function errorFromResult(result: string): StatusError {
  return result.trim().length > 0 ? { kind: "message", text: result } : { kind: "fallback" };
}

function statusLockReason(
  asking: StatusLockAsking,
  busy: boolean,
  t: AppTranslator<"leadBoard">,
): string | null {
  if (asking !== null) return t("status.lockOpenInput");
  return busy ? t("status.saving") : null;
}

function statusErrorText(
  errorState: StatusError | null,
  t: AppTranslator<"leadBoard">,
): string | null {
  if (errorState === null) return null;
  if (errorState.kind === "fallback") return t("status.saveFailed");
  return errorState.text;
}

interface StatusWrite {
  readonly item: StatusOverviewItem;
  readonly status: ItemWorkflowStatus;
  readonly focusKey: string | undefined;
  readonly input: ItemStatusInput | undefined;
}

async function sendStatus(
  handler: NonNullable<ActionProps["onSetStatus"]>,
  { item, status, focusKey, input }: StatusWrite,
): Promise<unknown> {
  return handler(item, status, input === undefined ? { focusKey } : { focusKey, input });
}

type StatusLockAsking = "paused" | "done" | null;

function useReturnToOrigin() {
  const origin = useRef<string | undefined>(undefined);
  const { mounted, returnFocus } = useStatusFocusReturn();
  const remember = (focusKey: string | undefined) => {
    origin.current = focusKey;
  };
  const returnToOrigin = () => {
    returnFocus(origin.current);
  };
  return { origin, mounted, returnFocus, remember, returnToOrigin };
}

interface WriteProgressArgs {
  readonly mounted: RefObject<boolean>;
  readonly onSaved: (focusKey: string | undefined) => void;
}

function useWriteProgress({ mounted, onSaved }: WriteProgressArgs) {
  const [busy, setBusy] = useState(false);
  const [errorState, setErrorState] = useState<StatusError | null>(null);
  const running = useRef(false);
  const begin = () => {
    running.current = true;
    setBusy(true);
    setErrorState(null);
  };
  const succeed = (result: unknown, focusKey: string | undefined) => {
    if (!mounted.current) return;
    if (typeof result === "string") setErrorState(errorFromResult(result));
    else onSaved(focusKey);
  };
  const fail = (error: unknown) => {
    if (mounted.current) setErrorState(errorFromThrown(error));
  };
  const end = () => {
    running.current = false;
    if (mounted.current) setBusy(false);
  };
  const clearError = () => {
    setErrorState(null);
  };
  return { busy, errorState, running, begin, succeed, fail, end, clearError };
}

interface StatusWriteArgs {
  readonly item: StatusOverviewItem;
  readonly onSetStatus: ActionProps["onSetStatus"];
  readonly setAsking: (asking: StatusLockAsking) => void;
}

function useStatusWrite({ item, onSetStatus, setAsking }: StatusWriteArgs) {
  const focus = useReturnToOrigin();
  const onSaved = (focusKey: string | undefined) => {
    setAsking(null);
    focus.returnFocus(focusKey);
  };
  const progress = useWriteProgress({ mounted: focus.mounted, onSaved });
  const record = async (status: ItemWorkflowStatus, input?: ItemStatusInput) => {
    if (!onSetStatus || progress.running.current) return;
    progress.begin();
    const focusKey = focus.origin.current;
    try {
      const write = { item, status, focusKey, input };
      progress.succeed(await sendStatus(onSetStatus, write), focusKey);
    } catch (error_) {
      progress.fail(error_);
    } finally {
      progress.end();
    }
  };
  const reset = () => {
    progress.clearError();
    focus.returnToOrigin();
  };
  return { ...progress, record, reset, remember: focus.remember };
}

interface StatusState {
  readonly asking: StatusLockAsking;
  readonly busy: boolean;
  readonly errorState: StatusError | null;
}

// The status menu stays closed to new choices while an input is open or a
// write is running; the reason is shown where the choices are.
function statusTexts({ asking, busy, errorState }: StatusState, t: AppTranslator<"leadBoard">) {
  return {
    error: statusErrorText(errorState, t),
    lockReason: statusLockReason(asking, busy, t),
  };
}

interface OverviewStatusInput {
  readonly asking: StatusLockAsking;
  readonly busy: boolean;
  readonly error: string | null;
  readonly lockReason: string | null;
  readonly choose: (
    _item: StatusOverviewItem,
    status: ItemWorkflowStatus,
    options?: SetStatusOptions,
  ) => void;
  readonly pause: (pausedReason: string) => undefined;
  readonly finish: () => undefined;
  readonly cancel: () => void;
}

export function useOverviewStatusInput(
  item: StatusOverviewItem,
  onSetStatus: ActionProps["onSetStatus"],
): OverviewStatusInput {
  const t = useTranslations("leadBoard");
  const [asking, setAsking] = useState<StatusLockAsking>(null);
  const write = useStatusWrite({ item, onSetStatus, setAsking });
  return {
    asking,
    busy: write.busy,
    ...statusTexts({ asking, ...write }, t),
    // The choose contract passes the item first; the hook closes over its own item.
    choose: (_item, status, { focusKey }: SetStatusOptions = {}) => {
      if (write.running.current || item.statusRiskText || asking !== null) return;
      write.remember(focusKey);
      write.clearError();
      const input = statusInputKind(item, status);
      if (input === null) void write.record(status);
      else setAsking(input);
    },
    pause: (pausedReason: string) => void write.record("paused", { pausedReason }),
    finish: () => void write.record("done", { nextStepAction: "clear" }),
    cancel: () => {
      if (write.running.current) return;
      setAsking(null);
      write.reset();
    },
  };
}
