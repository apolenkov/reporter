import { IconToggle, ToggleGroup } from "@weeklyreport/ui/components/ui/sheet/toggle-group";
import {
  Calendar,
  CodeXml,
  FlaskConical,
  Infinity as InfinityIcon,
  Layers,
  LifeBuoy,
  PenTool,
  Search,
} from "lucide-react";
import type { JSX } from "react";
import { toast } from "sonner";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { stageDisplayName } from "../../../../shared/lib/format/stage-label";
const stages = {
  Planning: Calendar,
  Analysis: Search,
  Design: PenTool,
  Development: CodeXml,
  Testing: FlaskConical,
  DevOps: InfinityIcon,
  Support: LifeBuoy,
};

export function StageIcon({ name }: { readonly name: string }): JSX.Element {
  const t = useTranslations("leadOverview");
  const locale = useAppLocale();
  const displayName = stageDisplayName(name, locale);
  const Icon = Object.hasOwn(stages, name) ? stages[name as keyof typeof stages] : Layers;
  return (
    <Icon role="img" aria-label={t("sh.sl", { name: displayName })} className="size-4">
      <title>{displayName}</title>
    </Icon>
  );
}
export function StageLegend(): JSX.Element {
  const t = useTranslations("leadOverview");
  const locale = useAppLocale();
  return (
    <div
      role="group"
      aria-label={t("rec.sl")}
      className="flex flex-wrap gap-x-4 gap-y-1 py-2 text-compact text-muted-foreground"
    >
      {Object.keys(stages).map((name) => (
        <span key={name} className="inline-flex items-center gap-1">
          <StageIcon name={name} />
          {stageDisplayName(name, locale)}
        </span>
      ))}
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
