"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import { Check, Copy } from "lucide-react";
import { type JSX, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { copyToClipboard } from "../../lib/runtime/clipboard";

const COPY_FEEDBACK_MS = 1500;

export interface CopyValueButtonProps {
  readonly value: string;
  readonly ariaLabel: string;
  readonly copiedAriaLabel: string;
  readonly copyLabel: string;
  readonly copiedLabel: string;
  readonly failedMessage: string;
}

function useCopyFeedback(value: string, failedMessage: string) {
  const [copied, setCopied] = useState(false);
  const feedbackTimer = useRef<number | null>(null);

  async function handleCopy() {
    const ok = await copyToClipboard(value);
    if (!ok) {
      toast.error(failedMessage);
      return;
    }
    setCopied(true);
    if (feedbackTimer.current !== null) {
      window.clearTimeout(feedbackTimer.current);
    }
    feedbackTimer.current = window.setTimeout(() => {
      setCopied(false);
      feedbackTimer.current = null;
    }, COPY_FEEDBACK_MS);
  }

  useEffect(() => {
    return () => {
      if (feedbackTimer.current !== null) {
        window.clearTimeout(feedbackTimer.current);
      }
    };
  }, []);

  return { copied, handleCopy };
}

/** Copies one raw value shown in a record's details and says whether it worked. */
export function CopyValueButton(props: CopyValueButtonProps): JSX.Element {
  const { copied, handleCopy } = useCopyFeedback(props.value, props.failedMessage);

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="xs"
        onClick={() => void handleCopy()}
        aria-label={copied ? props.copiedAriaLabel : props.ariaLabel}
      >
        {copied ? (
          <Check aria-hidden="true" className="size-3.5 text-[var(--color-primary)]" />
        ) : (
          <Copy aria-hidden="true" className="size-3.5" />
        )}
        {copied ? props.copiedLabel : props.copyLabel}
      </Button>
      {copied ? (
        <span className="sr-only" role="status" aria-live="polite" aria-atomic="true">
          {props.copiedLabel}
        </span>
      ) : null}
    </>
  );
}
