"use client";

import { useQueryClient } from "@tanstack/react-query";
import { LoaderCircle } from "lucide-react";
import { type JSX, useState } from "react";
import { toast } from "sonner";

import { useTranslations } from "../../../../i18n/provider";
import { logoutThenRedirect } from "../../../lib/navigation/logout-then-redirect";

const BUTTON_CLASS =
  "inline-flex items-center justify-center gap-2 rounded-[var(--radius-pill)] border border-[var(--color-border)] bg-[var(--color-card)] font-semibold text-[var(--color-muted-foreground)] transition-colors hover:border-[var(--color-brand-accent)] hover:text-[var(--color-foreground)]";
const ICON_SIZE_CLASS = "h-[var(--toolbar-control-h)] min-w-[var(--toolbar-control-h)] w-10";
const LABELLED_SIZE_CLASS = "min-h-11 px-4 text-sm";

export function NavLogoutButton({
  labelled = false,
}: {
  /** The menu has room for the word; the header shows the icon. */
  readonly labelled?: boolean;
}): JSX.Element {
  const t = useTranslations("nav");
  const label = t("logout.label");
  const queryClient = useQueryClient();
  const [pending, setPending] = useState(false);

  return (
    <button
      type="button"
      disabled={pending}
      aria-busy={pending}
      onClick={() => {
        setPending(true);
        const started = logoutThenRedirect(queryClient, "/", () => {
          setPending(false);
          toast.error(t("logout.failed"));
        });
        if (!started) setPending(false);
      }}
      data-testid="nav-logout"
      aria-label={labelled ? undefined : label}
      title={labelled ? undefined : label}
      className={`${BUTTON_CLASS} ${labelled ? LABELLED_SIZE_CLASS : ICON_SIZE_CLASS}`}
    >
      {pending ? (
        <LoaderCircle
          className="size-3.5 animate-spin motion-reduce:animate-none"
          aria-hidden="true"
          data-testid="nav-logout-spinner"
        />
      ) : (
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
      )}
      {labelled && label}
    </button>
  );
}
