import {
  ClipboardList,
  FlaskConical,
  Hammer,
  Headset,
  type LucideIcon,
  PenTool,
  Search,
  Server,
} from "lucide-react";

// One stage vocabulary for every surface: the overview, admin labels and the
// slide legend/watermarks all resolve icons and colours through this module.
export const STAGE_ORDER = [
  "Planning",
  "Analysis",
  "Design",
  "Development",
  "Testing",
  "DevOps",
  "Support",
] as const;

export const STAGE_ICONS: Readonly<Record<string, LucideIcon>> = {
  Planning: ClipboardList,
  Analysis: Search,
  Design: PenTool,
  Development: Hammer,
  Testing: FlaskConical,
  DevOps: Server,
  Support: Headset,
};

// Seven distinguishable hues that exclude the error/destructive red and each
// keep at least 3:1 contrast on the light card surface.
export const STAGE_COLOR_VARS: Readonly<Record<string, string>> = {
  Planning: "var(--color-stage-planning)",
  Analysis: "var(--color-stage-analysis)",
  Design: "var(--color-stage-design)",
  Development: "var(--color-stage-development)",
  Testing: "var(--color-stage-testing)",
  DevOps: "var(--color-stage-devops)",
  Support: "var(--color-stage-support)",
};

export function stageColorVar(stageName: string): string {
  return STAGE_COLOR_VARS[stageName] ?? "var(--color-muted-foreground)";
}
