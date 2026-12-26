"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import { IconToggle, ToggleGroup } from "@weeklyreport/ui/components/ui/sheet/toggle-group";
import { ChevronDown, Layers } from "lucide-react";
import { type JSX, useId, useState } from "react";
import { toast } from "sonner";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { stageDisplayName } from "../../../../shared/lib/format/stage/stage-label";
import {
  STAGE_ICONS,
  STAGE_ORDER,
  stageColorVar,
} from "../../../../shared/lib/format/stage/stage-presentation";

export function StageIcon({ name }: { readonly name: string }): JSX.Element {
  const t = useTranslations("leadOverview");
  const locale = useAppLocale();
  const displayName = stageDisplayName(name, locale);
  const Icon = STAGE_ICONS[name] ?? Layers;
  const color = Object.hasOwn(STAGE_ICONS, name) ? { color: stageColorVar(name) } : undefined;
  return (
    <Icon
      role="img"
      aria-label={t("sh.sl", { name: displayName })}
      style={color}
      className="size-4"
    >
      <title>{displayName}</title>
    </Icon>
  );
}
function LegendStages({ id }: { readonly id: string }) {
  const t = useTranslations("leadOverview");
  const locale = useAppLocale();
  return (
    <div
      id={id}
      role="group"
      aria-label={t("rec.sl")}
      className="flex flex-wrap gap-x-4 gap-y-2 py-1 text-compact text-muted-foreground"
    >
      {STAGE_ORDER.map((name) => (
        <span key={name} className="inline-flex items-center gap-1">
          <StageIcon name={name} />
          {stageDisplayName(name, locale)}
        </span>
      ))}
    </div>
  );
}
export function StageLegend(): JSX.Element {
  const t = useTranslations("leadOverview");
  const [open, setOpen] = useState(false);
  const panelId = useId();
  return (
    <div className="mb-2">
      <Button
        type="button"
        variant="bare"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => {
          setOpen((previous) => !previous);
        }}
        className="inline-flex min-h-[var(--touch-target-min)] items-center gap-1.5 rounded-[var(--radius-sm)] px-1.5 text-compact font-semibold text-[var(--color-primary)] hover:bg-[var(--color-surface-hover)]"
      >
        <ChevronDown aria-hidden="true" className={`size-4 ${open ? "" : "-rotate-90"}`} />
        {t("rec.sl")}
      </Button>
      {open ? <LegendStages id={panelId} /> : null}
    </div>
  );
}
export function StageToggles({
  owned,
  selected,
  onChange,
}: {
  readonly owned: readonly string[];
  readonly selected: readonly string[];
  readonly onChange: (names: string[]) => void;
}): JSX.Element {
  const t = useTranslations("leadOverview");
  const locale = useAppLocale();
  return (
    <ToggleGroup
      type="multiple"
      aria-label={t("sh.st")}
      className="flex flex-wrap"
      value={[...selected]}
      onValueChange={(names) => {
        if (names.length > 0) onChange(names);
        else toast.info(t("rec.ns"));
      }}
    >
      {[...new Set([...owned, ...selected])].map((name) => (
        <IconToggle key={name} value={name} label={stageDisplayName(name, locale)}>
          <StageIcon name={name} />
        </IconToggle>
      ))}
    </ToggleGroup>
  );
}
