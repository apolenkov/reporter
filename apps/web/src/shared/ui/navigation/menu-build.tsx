import type { JSX } from "react";

import { useTranslations } from "../../../i18n/provider";

// Keep the two build literals out of the runtime shared with the sign-in page.
export function MenuBuild(): JSX.Element {
  const t = useTranslations("nav");
  const stamp = process.env.WR_BUILD_STAMP;
  const changed = process.env.WR_BUILD_CHANGED === "1";
  return (
    // The floating feedback launcher can cover a wrapped date at large text sizes.
    <p className="text-xs text-[var(--color-muted-foreground)] tabular-nums [:root:has(agentation-toolbar)_&]:pr-14">
      {stamp ? t("menu.build", { stamp }) : t("menu.unknownBuild")}
      {stamp && changed && <> · {t("menu.localChanges")}</>}
    </p>
  );
}
