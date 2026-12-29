"use client";

import type { DbRole, ReseedVariant } from "@weeklyreport/shared";
import { Button } from "@weeklyreport/ui/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@weeklyreport/ui/components/ui/dropdown-menu";
import { Users } from "lucide-react";
import type { RefObject } from "react";
import { type JSX, useEffect, useRef } from "react";

import { useTranslations } from "../../../i18n/provider";
import { ConfirmationDialog } from "../dialogs/confirmation-dialog";
import {
  type DevIdentity,
  type DevRoleSwitcherState,
  type RoleSwitcherUser,
  useDevRoleSwitcher,
} from "./use-dev-role-switcher";

type DataResetVariant = ReseedVariant;

export const ROLE_ORDER = ["head", "admin", "lead", "viewer"] as const satisfies readonly DbRole[];
// Intentionally differs from schema order; exported only for the completeness test.
const MOBILE_MENU_ITEM_CLASS = "max-md:min-h-[var(--touch-target-min)]";

function UserItem({
  user,
  role,
  onSelect,
}: {
  readonly user: RoleSwitcherUser;
  readonly role: DbRole;
  readonly onSelect: (identity: DevIdentity) => void;
}) {
  return (
    <DropdownMenuItem
      onSelect={() => {
        onSelect({ role, email: user.email });
      }}
      data-testid={`dev-role-switcher-${role}-${user.email}`}
      className={`${MOBILE_MENU_ITEM_CLASS} flex flex-col items-start gap-0.5`}
    >
      <span className="font-medium">{user.name}</span>
      <span className="text-xs text-muted-foreground">{user.email}</span>
    </DropdownMenuItem>
  );
}

function RoleUserItems({
  users,
  onSelect,
}: {
  readonly users: readonly RoleSwitcherUser[];
  readonly onSelect: (identity: DevIdentity) => void;
}) {
  const t = useTranslations("site");
  const tCommon = useTranslations("common");
  return (
    <>
      {ROLE_ORDER.flatMap((role) => {
        const list = users.filter((u) => u.role === role);
        if (list.length === 0) return [];
        return [
          <DropdownMenuLabel
            key={`${role}-label`}
            className="text-xs uppercase tracking-wide text-muted-foreground"
          >
            {t("roleSwitcher.roleGroup", { role: tCommon(`roles.${role}`), count: list.length })}
          </DropdownMenuLabel>,
          ...list.map((u) => <UserItem key={u.id} user={u} role={role} onSelect={onSelect} />),
          <DropdownMenuSeparator key={`${role}-sep`} />,
        ];
      })}
    </>
  );
}

const DATA_RESET_ACTIONS = [
  ["minimal", "reseed-minimal"],
  ["demo", "reseed-demo"],
] as const satisfies readonly [DataResetVariant, string][];

function DataResetItems({ onReseed }: { readonly onReseed: (variant: DataResetVariant) => void }) {
  const t = useTranslations("site");
  return (
    <>
      {DATA_RESET_ACTIONS.map(([variant, testId]) => (
        <DropdownMenuItem
          key={variant}
          onSelect={() => {
            onReseed(variant);
          }}
          data-testid={`dev-role-switcher-${testId}`}
          className={MOBILE_MENU_ITEM_CLASS}
        >
          {t(`roleSwitcher.resetActions.${variant}`)}
        </DropdownMenuItem>
      ))}
    </>
  );
}

function RoleSwitcherTrigger({
  pending,
  triggerRef,
}: {
  readonly pending: boolean;
  readonly triggerRef: RefObject<HTMLButtonElement | null>;
}) {
  const t = useTranslations("site");
  const triggerLabel = t("roleSwitcher.triggerLabel");
  return (
    <DropdownMenuTrigger asChild>
      <Button
        ref={triggerRef}
        variant="outline"
        size="sm"
        disabled={pending}
        aria-busy={pending}
        aria-label={triggerLabel}
        title={triggerLabel}
        className="inline-flex h-8 max-md:min-h-[var(--touch-target-min)] max-md:min-w-[var(--touch-target-min)] items-center gap-1.5 rounded-[var(--radius-pill)] bg-[var(--color-card)] px-2.5 text-xs font-semibold text-[var(--color-muted-foreground)] shadow-none transition-colors hover:border-[var(--color-brand-accent)] hover:text-[var(--color-foreground)] data-[state=open]:border-[var(--color-status-at-risk-border)] data-[state=open]:bg-[var(--color-status-at-risk-bg)] data-[state=open]:text-[var(--color-status-at-risk-fg)]"
        data-testid="dev-role-switcher-trigger"
      >
        <Users className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      </Button>
    </DropdownMenuTrigger>
  );
}

function LoadStateItems({ isLoadingUsers, hasUsersError, retryUsers }: DevRoleSwitcherState) {
  const t = useTranslations("site");
  return (
    <>
      {isLoadingUsers && <DropdownMenuItem disabled>{t("roleSwitcher.loading")}</DropdownMenuItem>}
      {hasUsersError && (
        <DropdownMenuItem
          onSelect={() => {
            retryUsers();
          }}
          className="text-[var(--color-destructive)]"
        >
          {t("roleSwitcher.retryLoading")}
        </DropdownMenuItem>
      )}
    </>
  );
}

function RoleMenu(state: DevRoleSwitcherState) {
  const t = useTranslations("site");
  return (
    <DropdownMenuContent
      align="end"
      side="bottom"
      className="max-h-[80dvh] w-72 max-w-[calc(100vw-1rem)] overflow-y-auto"
    >
      <DropdownMenuLabel>{t("roleSwitcher.loginAs")}</DropdownMenuLabel>
      <DropdownMenuSeparator />
      <LoadStateItems {...state} />
      <RoleUserItems users={state.users} onSelect={state.switchTo} />
      <DropdownMenuLabel>{t("roleSwitcher.dataLabel")}</DropdownMenuLabel>
      <DataResetItems onReseed={state.requestReseed} />
      <DropdownMenuSeparator />
      <DropdownMenuItem
        onSelect={() => {
          state.logout();
        }}
        data-testid="dev-role-switcher-logout"
        className={MOBILE_MENU_ITEM_CLASS}
      >
        {t("roleSwitcher.logout")}
      </DropdownMenuItem>
    </DropdownMenuContent>
  );
}

function ReseedDescription(state: DevRoleSwitcherState) {
  const t = useTranslations("site");
  const { resetVariant } = state;
  return (
    <span className="grid">
      <span
        className={
          state.resetFailed ? "invisible col-start-1 row-start-1" : "col-start-1 row-start-1"
        }
      >
        {t("roleSwitcher.resetDescription", {
          variant: resetVariant ?? t("roleSwitcher.selectedDataset"),
        })}
      </span>
      <span
        role={state.resetFailed ? "alert" : undefined}
        className={`col-start-1 row-start-1 text-destructive ${state.resetFailed ? "" : "invisible"}`}
      >
        {t("roleSwitcher.reseedFailed")}
      </span>
    </span>
  );
}

function ReseedConfirmation(state: DevRoleSwitcherState) {
  const t = useTranslations("site");
  const { resetVariant } = state;
  return (
    <ConfirmationDialog
      open={resetVariant !== null}
      onClose={state.cancelReseed}
      onConfirm={state.confirmReseed}
      title={t("roleSwitcher.resetTitle")}
      description={<ReseedDescription {...state} />}
      confirmLabel={t("roleSwitcher.resetConfirm")}
      pendingLabel={t("roleSwitcher.resetPending")}
      variant="destructive"
      isPending={state.pending}
      testId="dev-role-switcher-reset-confirm"
    />
  );
}

export function DevRoleSwitcher(): JSX.Element | null {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const state = useDevRoleSwitcher();
  const { pending, focusRecoveryToken } = state;

  useEffect(() => {
    if (!pending && focusRecoveryToken > 0) triggerRef.current?.focus();
  }, [focusRecoveryToken, pending]);

  if (!state.enabled) return null;

  return (
    <div className="contents">
      <DropdownMenu>
        <RoleSwitcherTrigger pending={pending} triggerRef={triggerRef} />
        <RoleMenu {...state} />
      </DropdownMenu>
      <ReseedConfirmation {...state} />
    </div>
  );
}
