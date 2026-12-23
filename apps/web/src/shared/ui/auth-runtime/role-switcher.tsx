"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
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
import { type JSX, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { useTranslations } from "../../../i18n/provider";
import { useQueryErrorHandler } from "../../hooks/query/use-query-error-handler";
import { buildDevLoginHref } from "../../lib/auth/dev-login-href";
import { logoutThenRedirect } from "../../lib/auth/logout-then-redirect";
import { webEnv } from "../../lib/runtime/web-env";
import { useTRPC } from "../../lib/trpc/trpc-context";
import { ConfirmationDialog } from "../dialogs/confirmation-dialog";

type DataResetVariant = ReseedVariant;

export const ROLE_ORDER = ["head", "admin", "lead", "viewer"] as const satisfies readonly DbRole[];
// Intentionally differs from schema order; exported only for the completeness test.
const DEV_USERS_STALE_TIME_MS = 60_000;
const MOBILE_MENU_ITEM_CLASS = "max-md:min-h-[var(--touch-target-min)]";

interface RoleSwitcherUser {
  readonly id: string;
  readonly name: string;
  readonly email: string;
  readonly role: DbRole;
}

function RoleUserItems({
  users,
  onSelect,
}: {
  readonly users: readonly RoleSwitcherUser[];
  readonly onSelect: (identity: { role: DbRole; email: string }) => void;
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
          ...list.map((u) => (
            <DropdownMenuItem
              key={u.id}
              onSelect={() => {
                onSelect({ role, email: u.email });
              }}
              data-testid={`dev-role-switcher-${role}-${u.email}`}
              className={`${MOBILE_MENU_ITEM_CLASS} flex flex-col items-start gap-0.5`}
            >
              <span className="font-medium">{u.name}</span>
              <span className="text-xs text-muted-foreground">{u.email}</span>
            </DropdownMenuItem>
          )),
          <DropdownMenuSeparator key={`${role}-sep`} />,
        ];
      })}
    </>
  );
}

const DATA_RESET_ACTIONS = [
  ["minimal", "reseed-minimal"],
  ["demo", "reseed-demo"],
  ["full", "reseed-full"],
  ["stress", "reseed-stress"],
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

function useDevRoleSwitcher() {
  const t = useTranslations("site");
  const [pending, setPending] = useState(false);
  const [resetVariant, setResetVariant] = useState<DataResetVariant | null>(null);
  const [focusRecoveryToken, setFocusRecoveryToken] = useState(0);
  const trpc = useTRPC();
  const queryClient = useQueryClient();

  const enabled = webEnv.devRoleSwitcher();

  const usersQ = useQuery({
    ...trpc.dev.listUsers.queryOptions(),
    enabled,
    staleTime: DEV_USERS_STALE_TIME_MS,
  });

  useQueryErrorHandler(usersQ, {
    event: "devRoleSwitcher.users.load_failed",
    component: "DevRoleSwitcher",
    procedure: "dev.listUsers",
  });

  const recoverFromFailure = () => {
    setPending(false);
    setFocusRecoveryToken((token) => token + 1);
  };
  const stayLoggedIn = () => {
    recoverFromFailure();
    toast.error(t("roleSwitcher.logoutFailed"));
  };
  const logoutThen = (href: string) => {
    const started = logoutThenRedirect(queryClient, href, stayLoggedIn);
    if (!started) recoverFromFailure();
    return started;
  };

  // The confirmation stays mounted and locked until the wipe settles, so the
  // destructive in-flight state is visible instead of only the disabled trigger.
  const wipeAndReseedMut = useMutation(
    trpc.dev.wipeAndReseed.mutationOptions({
      onSuccess: () => {
        setResetVariant(null);
        logoutThen("/");
      },
      onError: (error) => {
        setResetVariant(null);
        recoverFromFailure();
        toast.error(t("roleSwitcher.reseedFailed", { message: error.message }));
      },
    }),
  );

  return {
    enabled,
    pending,
    focusRecoveryToken,
    usersQ,
    users: usersQ.data ?? [],
    switchTo: (identity: { role: DbRole; email: string }) => {
      setPending(true);
      logoutThen(buildDevLoginHref(identity.role, identity.email));
    },
    logout: () => {
      setPending(true);
      logoutThen("/");
    },
    requestReseed: (variant: DataResetVariant) => {
      setResetVariant(variant);
    },
    cancelReseed: () => {
      setResetVariant(null);
    },
    confirmReseed: () => {
      if (resetVariant === null) return;
      setPending(true);
      wipeAndReseedMut.mutate({ variant: resetVariant });
    },
    resetVariant,
    retryUsers: () => {
      void usersQ.refetch().catch(() => undefined);
    },
  };
}

export function DevRoleSwitcher(): JSX.Element | null {
  const t = useTranslations("site");
  const triggerRef = useRef<HTMLButtonElement>(null);
  const {
    enabled,
    pending,
    focusRecoveryToken,
    usersQ,
    users,
    switchTo,
    logout,
    requestReseed,
    cancelReseed,
    confirmReseed,
    resetVariant,
    retryUsers,
  } = useDevRoleSwitcher();

  useEffect(() => {
    if (!pending && focusRecoveryToken > 0) triggerRef.current?.focus();
  }, [focusRecoveryToken, pending]);

  if (!enabled) return null;

  return (
    <div className="contents">
      <DropdownMenu>
        <RoleSwitcherTrigger pending={pending} triggerRef={triggerRef} />
        <DropdownMenuContent
          align="end"
          side="bottom"
          className="max-h-[80dvh] w-72 max-w-[calc(100vw-1rem)] overflow-y-auto"
        >
          <DropdownMenuLabel>{t("roleSwitcher.loginAs")}</DropdownMenuLabel>
          <DropdownMenuSeparator />
          {usersQ.isLoading && (
            <DropdownMenuItem disabled>{t("roleSwitcher.loading")}</DropdownMenuItem>
          )}
          {usersQ.error && (
            <DropdownMenuItem
              onSelect={() => {
                retryUsers();
              }}
              className="text-[var(--color-destructive)]"
            >
              {t("roleSwitcher.retryLoading")}
            </DropdownMenuItem>
          )}
          <RoleUserItems users={users} onSelect={switchTo} />
          <DropdownMenuLabel>{t("roleSwitcher.dataLabel")}</DropdownMenuLabel>
          <DataResetItems onReseed={requestReseed} />
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onSelect={() => {
              logout();
            }}
            data-testid="dev-role-switcher-logout"
            className={MOBILE_MENU_ITEM_CLASS}
          >
            {t("roleSwitcher.logout")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <ConfirmationDialog
        open={resetVariant !== null}
        onClose={cancelReseed}
        onConfirm={confirmReseed}
        title={t("roleSwitcher.resetTitle")}
        description={t("roleSwitcher.resetDescription", {
          variant: resetVariant ?? t("roleSwitcher.selectedDataset"),
        })}
        confirmLabel={t("roleSwitcher.resetConfirm")}
        variant="destructive"
        isPending={pending}
        testId="dev-role-switcher-reset-confirm"
      />
    </div>
  );
}
