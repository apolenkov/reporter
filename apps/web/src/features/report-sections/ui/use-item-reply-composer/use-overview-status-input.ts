"use client";

import type { ItemWorkflowStatus } from "@weeklyreport/shared";
import { useEffect, useRef, useState } from "react";

import { type AppTranslator, useTranslations } from "../../../../i18n/provider";
import { getClientErrorDetails } from "../../../../shared/lib/errors/client-error-reporting";
import { mutationErrorMessage } from "../../../../shared/lib/errors/mutation-error-message";
import { statusInputKind } from "../../model/item-status/item-status";
import type { ItemStatusInput } from "../../model/lead-actions/lead-item-status-patch";
import type { StatusOverviewItem } from "../../model/status-overview-next-step/status-overview";
import type { ActionProps } from "../status-overview-inline-item-editor/status-overview-item-actions";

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

async function sendStatus(
  handler: NonNullable<ActionProps["onSetStatus"]>,
  item: StatusOverviewItem,
  status: ItemWorkflowStatus,
  context: {
    readonly focusKey: string | undefined;
    readonly input: ItemStatusInput | undefined;
  },
): Promise<unknown> {
  return context.input === undefined
    ? handler(item, status, context.focusKey)
    : handler(item, status, context.focusKey, context.input);
}

type StatusLockAsking = "paused" | "done" | null;

interface OverviewStatusInput {
  readonly asking: StatusLockAsking;
  readonly busy: boolean;
  readonly error: string | null;
  readonly lockReason: string | null;
  readonly choose: (
    _item: StatusOverviewItem,
    status: ItemWorkflowStatus,
    focusKey?: string,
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
  const [busy, setBusy] = useState(false);
  const [errorState, setErrorState] = useState<StatusError | null>(null);
  const running = useRef(false);
  const origin = useRef<string | undefined>(undefined);
  const { mounted, returnFocus } = useStatusFocusReturn();
  const record = async (status: ItemWorkflowStatus, input?: ItemStatusInput) => {
    if (!onSetStatus || running.current) return;
    running.current = true;
    setBusy(true);
    setErrorState(null);
    const focusKey = origin.current;
    try {
      const result = await sendStatus(onSetStatus, item, status, {
        focusKey,
        input,
      });
      if (mounted.current) {
        if (typeof result === "string") setErrorState(errorFromResult(result));
        else {
          setAsking(null);
          returnFocus(focusKey);
        }
      }
    } catch (error_) {
      if (mounted.current) setErrorState(errorFromThrown(error_));
    } finally {
      running.current = false;
      if (mounted.current) setBusy(false);
    }
  };
  // The status menu stays closed to new choices while an input is open or a
  // write is running; the reason is shown where the choices are.
  const lockReason = statusLockReason(asking, busy, t);
  const error = statusErrorText(errorState, t);
  return {
    asking,
    busy,
    error,
    lockReason,
    choose: (_item: StatusOverviewItem, status: ItemWorkflowStatus, focusKey?: string) => {
      if (running.current || item.statusRiskText || asking !== null) return;
      origin.current = focusKey;
      setErrorState(null);
      const input = statusInputKind(item, status);
      if (input === null) void record(status);
      else setAsking(input);
    },
    pause: (pausedReason: string) => void record("paused", { pausedReason }),
    finish: () => void record("done", { nextStepAction: "clear" }),
    cancel: () => {
      if (running.current) return;
      setAsking(null);
      setErrorState(null);
      returnFocus(origin.current);
    },
  };
}
