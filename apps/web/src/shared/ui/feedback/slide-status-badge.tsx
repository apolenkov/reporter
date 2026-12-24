"use client";

import type { CanonicalStatus, UnbackedMark } from "@weeklyreport/shared";
import { Badge } from "@weeklyreport/ui/components/ui/badge";
import { createElement, type JSX } from "react";

import { useAppLocale } from "../../../i18n/provider";
import { unbackedMarkText } from "../../lib/format/unbacked-mark";
import { statusIconClassName } from "../../lib/status/status-presentation";
import {
  statusIcon,
  statusLabel,
  type StatusLabelVariant,
  statusToneClassName,
} from "../../lib/status/status-presentation";

// Triangle for at-risk, octagon for blocked (and the on-track/empty glyphs):
// the shape carries the status even when the hue is lost.
export function StatusGlyph({
  status,
  className = "h-3.5 w-3.5",
}: {
  readonly status: CanonicalStatus;
  readonly className?: string | undefined;
}): JSX.Element {
  const Icon = statusIcon(status, "product");
  return (
    <span
      data-status-icon="true"
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center ${statusIconClassName(status)} ${className}`}
    >
      {createElement(Icon, { "aria-hidden": true, className: "size-full" })}
    </span>
  );
}

// No pre-formatted tone prop — callers must go through the canonical map.
export function SlideStatusBadge({
  status,
  labelVariant,
}: {
  readonly status: CanonicalStatus;
  readonly labelVariant: StatusLabelVariant;
}): JSX.Element {
  const locale = useAppLocale();
  return (
    <Badge
      tone="plain"
      data-testid="slide-status-badge"
      className={`gap-1 border px-2.5 py-1 ${statusToneClassName(status)}`}
    >
      <StatusGlyph status={status} />
      {statusLabel(status, labelVariant, locale)}
    </Badge>
  );
}

/** Says beside a status that the author marked it red or yellow without a risk. */
export function UnbackedMarkNote({
  mark,
}: {
  readonly mark: UnbackedMark | null | undefined;
}): JSX.Element | null {
  const locale = useAppLocale();
  if (mark == null) return null;
  return (
    <span className="block break-words hyphens-auto text-xs font-medium text-[var(--color-foreground)]">
      {unbackedMarkText(mark, locale)}
    </span>
  );
}
