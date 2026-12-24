"use client";

import type { ReactNode } from "react";
import type { JSX } from "react";

import { QuickJumpNavEntry } from "../../../../features/keyboard-commands";
import { LocaleSwitcher } from "../../../../i18n/locale-switcher";
import { ThemeMenu } from "../../../../theme/theme-switcher";
import { webEnv } from "../../../lib/runtime/web-env";
import { DevRoleSwitcher } from "../../role-switcher/role-switcher";
import { NavLogoutButton } from "./nav-logout-button";

const SKELETON_CLASS = "rounded-[var(--radius-pill)] bg-[var(--color-muted)]/40";

export function NavRightRail({
  sessionLoading,
  hasUser,
  menu,
  appearance = "default",
}: {
  readonly sessionLoading: boolean;
  readonly hasUser: boolean;
  // Compact-viewport navigation trigger; sits last so it ends the rail.
  readonly menu?: ReactNode;
  // The quiet header leaves language, theme and Sign out to the menu at every width.
  readonly appearance?: "default" | "quiet" | undefined;
}): JSX.Element {
  if (appearance === "quiet") {
    return (
      <>
        {!sessionLoading && webEnv.devRoleSwitcher() && <DevRoleSwitcher />}
        {menu}
      </>
    );
  }
  // Below xl the menu holds the language and Sign out, so the rail keeps room
  // for the name and the role. The skeletons hold the height of what replaces them.
  return (
    <div className="flex items-center justify-end gap-2">
      <div className="hidden items-center gap-2 xl:flex">
        <QuickJumpNavEntry variant="rail" />
        <LocaleSwitcher />
        <ThemeMenu />
        {hasUser && <NavLogoutButton />}
        {sessionLoading && (
          <div
            className={`h-[var(--toolbar-control-h)] w-10 ${SKELETON_CLASS}`}
            aria-hidden="true"
          />
        )}
      </div>
      {sessionLoading ? (
        <div className={`size-11 xl:hidden ${SKELETON_CLASS}`} aria-hidden="true" />
      ) : (
        webEnv.devRoleSwitcher() && <DevRoleSwitcher />
      )}
      {menu}
    </div>
  );
}
