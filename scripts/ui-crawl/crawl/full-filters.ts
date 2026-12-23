import type { FullControl, FullProbe } from "../full-probe/full-probe.ts";
import { pairwise } from "../pairwise/pairwise.ts";
import { findFullControl } from "./full-plan.ts";

export type FullFactor = Readonly<{
  id: string;
  values: readonly string[];
  controls: readonly FullControl[];
  kind: "select" | "choice" | "toggle";
}>;

export type FilterPlan = Readonly<{
  factors: readonly FullFactor[];
  combinations: readonly Readonly<Record<string, string>>[];
}>;

function addSelect(factors: Map<string, FullFactor>, control: FullControl): void {
  factors.set(control.elementId, {
    id: control.elementId,
    values: control.options,
    controls: [control],
    kind: "select",
  });
}

/** Tabs and radios of one group are values of a single factor. */
function addChoice(factors: Map<string, FullFactor>, group: string, control: FullControl): void {
  const previous = factors.get(group);
  factors.set(group, {
    id: group,
    values: [...(previous?.values ?? []), control.elementId],
    controls: [...(previous?.controls ?? []), control],
    kind: "choice",
  });
}

function addToggle(factors: Map<string, FullFactor>, control: FullControl): void {
  factors.set(control.elementId, {
    id: control.elementId,
    values: ["off", "on"],
    controls: [control],
    kind: "toggle",
  });
}

function addFactor(factors: Map<string, FullFactor>, control: FullControl): void {
  const role = control.role ?? "";
  if (control.tag === "select") addSelect(factors, control);
  else if (["tab", "radio"].includes(role) && control.group)
    addChoice(factors, control.group, control);
  else if (["switch", "checkbox"].includes(role)) addToggle(factors, control);
}

/** Only finite, policy-approved controls participate; free text requires a named fixture. */
export function filterPlan(controls: readonly FullControl[]): FilterPlan {
  const factors = new Map<string, FullFactor>();
  for (const control of controls) addFactor(factors, control);
  const finite = [...factors.values()].filter((factor) => factor.values.length > 1);
  return {
    factors: finite,
    combinations: finite.length > 0 ? pairwise(finite) : [],
  };
}

export function factorValue(probe: FullProbe, factor: FullFactor): string | undefined {
  if (factor.kind === "choice")
    return factor.controls.find((control) => findFullControl(probe, control.elementId)?.selected)
      ?.elementId;
  const control = findFullControl(probe, factor.id);
  if (!control) return undefined;
  if (factor.kind === "select") return control.value;
  if (control.selected) return "on";
  return "off";
}

/** Resolve again after each selection: a preceding filter can remove a later option. */
export function factorTarget(
  probe: FullProbe,
  factor: FullFactor,
  value: string,
): FullControl | undefined {
  const id = factor.kind === "choice" ? value : factor.id;
  const live = findFullControl(probe, id);
  if (!live || live.disabled) return undefined;
  if (factor.kind === "select")
    return live.options.includes(value) ? { ...live, alternatives: [value] } : undefined;
  return live;
}
