"use client";

import { Lock } from "lucide-react";
import { type JSX, useRef } from "react";

import { useTranslations } from "../../../i18n/provider";
import { useSdlcTooltip } from "../feedback/sdlc-tooltip";

type LockBadgeVariant = "default" | "slim";

interface LockBadgeProps {
  readonly authorName: string | null | undefined;
  // Default matches action buttons; slim is for compact cards.
  readonly variant?: LockBadgeVariant;
}

export function LockBadge({ authorName, variant = "default" }: LockBadgeProps): JSX.Element {
  const t = useTranslations("leadRecords");
  const ref = useRef<HTMLDivElement | null>(null);
  const tooltip = useSdlcTooltip();
  const lockDescription = t("shared.feedback.readOnlyBy", {
    name: authorName ?? t("shared.feedback.anotherReporter"),
  });
  const tooltipContent = t("shared.feedback.lockTooltip", { description: lockDescription });

  function handleEnter() {
    const el = ref.current;
    if (!el) return;
    tooltip.show(el.getBoundingClientRect(), tooltipContent);
  }
  function handleLeave() {
    tooltip.hide();
  }

  const sizing = variant === "slim" ? "min-h-6 min-w-6 p-1" : "min-h-[34px] min-w-[34px] p-1.5";
  const iconSize = variant === "slim" ? "h-3 w-3" : "h-4 w-4";

  return (
    <div
      ref={ref}
      className={`flex ${sizing} cursor-default items-center justify-center rounded-full border border-[var(--color-border)] bg-[var(--color-card)] text-[var(--color-muted-foreground)]`}
      role="img"
      aria-label={lockDescription}
      onMouseEnter={handleEnter}
      onMouseLeave={handleLeave}
    >
      <Lock className={iconSize} aria-hidden="true" />
    </div>
  );
}
