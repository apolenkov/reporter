"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import { IconToggle, ToggleGroup } from "@weeklyreport/ui/components/ui/sheet/toggle-group";
import { ChevronDown, Layers } from "lucide-react";
import { type JSX, useId, useState } from "react";
import { toast } from "sonner";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { usePhone } from "../../../../shared/hooks/viewport/use-phone";
import {
  stageDisplayList,
  stageDisplayName,
} from "../../../../shared/lib/format/stage/stage-label";
import {
  STAGE_ICONS,
  STAGE_ORDER,
  stageColorVar,
} from "../../../../shared/lib/format/stage/stage-presentation";
import { useFormKeys } from "../../../../shared/lib/keyboard/form-keys";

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
export function LegendStages({ id }: { readonly id?: string }): JSX.Element {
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
export function StageLegend({
  phoneOnly = false,
}: {
  readonly phoneOnly?: boolean;
}): JSX.Element | null {
  const t = useTranslations("leadOverview");
  const [open, setOpen] = useState(false);
  const panelId = useId();
  // The classic view shows icons on wide screens. The editable week needs a key on touch screens.
  const phone = usePhone();
  if (phoneOnly && !phone) return null;
  return (
    <div className={phoneOnly ? "mb-2" : "mb-2 max-md:hidden"}>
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
export function StageSelectionLabel({
  selected,
}: {
  readonly selected: readonly string[];
}): JSX.Element {
  const t = useTranslations("leadOverview");
  const locale = useAppLocale();
  const name = stageDisplayList(selected, locale);
  return (
    <legend className="mb-2 max-w-full text-compact font-semibold wrap-anywhere text-muted-foreground">
      {name ? t("sh.sl", { name }) : t("sh.st")}
    </legend>
  );
}

interface StageToggleProps {
  readonly owned: readonly string[];
  readonly selected: readonly string[];
  readonly disabled?: boolean;
  readonly allowEmpty?: boolean;
  readonly onChange: (names: string[]) => void;
}

function NamedStage({ name, eligible }: { readonly name: string; readonly eligible: boolean }) {
  const t = useTranslations("leadOverview");
  const locale = useAppLocale();
  const onKeyDown = useFormKeys();
  // Without a pointer there is no hint over an icon, so a phone names the stage.
  const phone = usePhone();
  const iconOnly = eligible && Object.hasOwn(STAGE_ICONS, name) && !phone;
  const label = stageDisplayName(name, locale) + (eligible ? "" : t("rf.nl"));
  return (
    <IconToggle
      value={name}
      onKeyDown={onKeyDown}
      label={label}
      className={`gap-1.5 border border-border data-[state=on]:border-primary data-[state=on]:bg-muted data-[state=on]:text-primary data-[state=on]:ring-1 data-[state=on]:ring-inset data-[state=on]:ring-primary [&_svg]:shrink-0 ${iconOnly ? "size-11 [&_svg]:size-5" : "h-auto min-h-11 w-auto px-2 text-compact pointer-coarse:h-auto pointer-coarse:w-auto"}`}
    >
      <StageIcon name={name} />
      {!iconOnly && <span className="text-left [overflow-wrap:anywhere]">{label}</span>}
    </IconToggle>
  );
}

export function StageToggles(props: StageToggleProps): JSX.Element {
  const { owned, selected, onChange, disabled, allowEmpty } = props;
  const t = useTranslations("leadOverview");
  return (
    <ToggleGroup
      type="multiple"
      aria-label={t("sh.st")}
      disabled={disabled ?? false}
      className="flex min-w-0 flex-wrap gap-2"
      value={[...selected]}
      onValueChange={(names) => {
        if (allowEmpty || names.length > 0) onChange(names);
        else toast.info(t("rec.ns"));
      }}
    >
      {[...new Set([...owned, ...selected])].map((name) => (
        <NamedStage key={name} name={name} eligible={owned.includes(name)} />
      ))}
    </ToggleGroup>
  );
}
