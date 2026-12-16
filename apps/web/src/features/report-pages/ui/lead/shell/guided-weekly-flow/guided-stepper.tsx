"use client";

import type { JSX } from "react";

import type { GuidedWeeklyStep } from "./guided-weekly-model";

interface GuidedStepperProps {
  readonly activeStep: GuidedWeeklyStep;
  readonly openCarryCount: number;
  readonly carriedCount: number;
  readonly currentCount: number;
  readonly nextCount: number;
  readonly blockerCount: number;
  readonly disabled: boolean;
  readonly onSelectStep: (step: GuidedWeeklyStep) => void;
}

function carryStepBadge(openCarryCount: number, carriedCount: number): string {
  if (openCarryCount > 0) return `${String(openCarryCount)} open`;
  if (carriedCount > 0) return `${String(carriedCount)} carried`;
  return "All handled";
}

interface StepDefinition {
  readonly id: GuidedWeeklyStep;
  readonly title: string;
  readonly description: string;
  readonly badge: string;
}

export function GuidedStepper({
  activeStep,
  openCarryCount,
  carriedCount,
  currentCount,
  nextCount,
  blockerCount,
  disabled,
  onSelectStep,
}: GuidedStepperProps): JSX.Element {
  const steps: readonly StepDefinition[] = [
    {
      id: "carry",
      title: "1. Carry from last week",
      description: "Review and carry open items",
      badge: carryStepBadge(openCarryCount, carriedCount),
    },
    {
      id: "write",
      title: "2. Write & plan",
      description: "This week and next week",
      badge: `${String(currentCount)} this week · ${String(nextCount)} planned`,
    },
    {
      id: "preview",
      title: "3. Preview & submit",
      description: "Head view and readiness",
      badge: blockerCount > 0 ? `${String(blockerCount)} to fix` : "Ready",
    },
  ];

  return (
    <nav aria-label="Weekly report steps" className="min-w-0">
      <ol aria-label="Report steps" className="grid gap-2 md:grid-cols-3">
        {steps.map((step) => {
          const active = step.id === activeStep;
          return (
            <li key={step.id} className="min-w-0">
              <button
                type="button"
                disabled={disabled && !active}
                aria-current={active ? "step" : undefined}
                data-guided-step={step.id}
                onClick={() => onSelectStep(step.id)}
                className={`flex min-h-[var(--touch-target-min)] w-full min-w-0 items-center justify-between gap-2 rounded-[var(--radius)] border px-3 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)] disabled:cursor-not-allowed disabled:opacity-55 ${
                  active
                    ? "border-[var(--color-toggle-active)] bg-[var(--color-toggle-active)] text-[var(--color-on-dark)]"
                    : "border-[var(--color-border)] bg-[var(--color-card)] text-[var(--color-foreground)] hover:bg-[var(--color-surface-hover)]"
                }`}
              >
                <span className="min-w-0">
                  <span className="block text-sm font-semibold">{step.title}</span>
                  <span
                    className={`block text-xs ${active ? "opacity-80" : "text-[var(--color-muted-foreground)]"}`}
                  >
                    {step.description}
                  </span>
                </span>
                <span
                  className={`shrink-0 rounded-[var(--radius-pill)] px-2 py-0.5 text-xs font-semibold ${
                    active
                      ? "bg-white/20 text-[var(--color-on-dark)]"
                      : "bg-[var(--color-muted)] text-[var(--color-foreground)]"
                  }`}
                >
                  {step.badge}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
