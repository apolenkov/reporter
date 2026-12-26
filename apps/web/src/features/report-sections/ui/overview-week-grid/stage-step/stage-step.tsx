"use client";

import type { ReactNode } from "react";
import type { JSX } from "react";

import { StageMultiSelect } from "./stage-multi-select";

interface StageStepProps {
  readonly id: string;
  readonly stageNames: readonly string[];
  readonly availableStages: readonly string[];
  readonly isDeadEnd: boolean;
  readonly error: string | undefined;
  readonly onChange: (next: readonly string[]) => void;
  readonly previewSeverity?: "at-risk" | "blocked";
  readonly deadEndNotice: ReactNode;
}

export function StageStep({
  id,
  stageNames,
  availableStages,
  isDeadEnd,
  error,
  onChange,
  previewSeverity,
  deadEndNotice,
}: StageStepProps): JSX.Element {
  return (
    <>
      <StageMultiSelect
        id={id}
        value={stageNames}
        stages={availableStages}
        error={isDeadEnd ? undefined : error}
        onChange={onChange}
        previewSeverity={previewSeverity}
      />
      {isDeadEnd && (
        <p role="status" className="text-compact text-[var(--color-destructive)]">
          {deadEndNotice}
        </p>
      )}
    </>
  );
}
