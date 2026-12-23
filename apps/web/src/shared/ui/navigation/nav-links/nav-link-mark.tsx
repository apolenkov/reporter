"use client";

import { Badge } from "@weeklyreport/ui/components/ui/badge";
import { MessageSquareWarning } from "lucide-react";
import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import type { NavLinkMark } from "./nav-links";

// Icon, count and a word for screen readers: the mark never relies on color alone.
export function NavLinkMarkBadge({ mark }: { readonly mark: NavLinkMark }): JSX.Element {
  const t = useTranslations("nav");
  return (
    <Badge tone="atRisk" data-testid="nav-returned-mark" className="ml-1 gap-1 px-1.5">
      <MessageSquareWarning aria-hidden="true" className="size-3 shrink-0" />
      <span aria-hidden="true">{mark.count}</span>
      <span className="sr-only">{t("marks.returned", { count: mark.count })}</span>
    </Badge>
  );
}
