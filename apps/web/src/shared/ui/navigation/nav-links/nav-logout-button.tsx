"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { type JSX, useState } from "react";
import { toast } from "sonner";

import { useTranslations } from "../../../../i18n/provider";
import { logoutThenRedirect } from "../../../lib/auth/logout-then-redirect";
import { HintTooltip } from "../../report-shell/reason-tooltip";

function LogoutIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      data-testid="nav-logout-icon"
    >
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <polyline points="16 17 21 12 16 7" />
      <line x1="21" y1="12" x2="9" y2="12" />
    </svg>
  );
}

function useLogout() {
  const t = useTranslations("nav");
  const queryClient = useQueryClient();
  const [pending, setPending] = useState(false);
  const logout = () => {
    setPending(true);
    const started = logoutThenRedirect(queryClient, "/", () => {
      setPending(false);
      toast.error(t("logout.failed"));
    });
    if (!started) setPending(false);
  };
  return { pending, logout };
}

export function NavLogoutButton({
  labelled = false,
}: {
  /** The menu has room for the word; the header shows the icon. */
  readonly labelled?: boolean;
}): JSX.Element {
  const t = useTranslations("nav");
  const label = t("logout.label");
  const { pending, logout } = useLogout();

  const button = (
    <Button
      type="button"
      variant="outline"
      size={labelled ? "touch" : "icon-sm"}
      busy={pending}
      onClick={logout}
      data-testid="nav-logout"
      aria-label={labelled ? undefined : label}
    >
      {pending ? null : <LogoutIcon />}
      {labelled && label}
    </Button>
  );
  return labelled ? button : <HintTooltip content={label}>{button}</HintTooltip>;
}
