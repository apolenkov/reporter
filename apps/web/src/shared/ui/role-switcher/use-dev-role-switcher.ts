import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { DbRole, ReseedVariant } from "@weeklyreport/shared";
import { useState } from "react";
import { toast } from "sonner";

import { useTranslations } from "../../../i18n/provider";
import { useQueryErrorHandler } from "../../hooks/query/use-query-error-handler";
import { buildDevLoginHref } from "../../lib/auth/dev-login-href";
import { logoutThenRedirect } from "../../lib/auth/logout-then-redirect";
import { webEnv } from "../../lib/runtime/web-env";
import { useTRPC } from "../../lib/trpc/trpc-context";

const DEV_USERS_STALE_TIME_MS = 60_000;

export interface RoleSwitcherUser {
  readonly id: string;
  readonly name: string;
  readonly email: string;
  readonly role: DbRole;
}

export interface DevIdentity {
  readonly role: DbRole;
  readonly email: string;
}

function useDevUsers() {
  const trpc = useTRPC();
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
  return { enabled, usersQ };
}

function useLogoutFlow() {
  const t = useTranslations("site");
  const [pending, setPending] = useState(false);
  const [focusRecoveryToken, setFocusRecoveryToken] = useState(0);
  const queryClient = useQueryClient();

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
  return { pending, setPending, focusRecoveryToken, recoverFromFailure, logoutThen };
}

// The confirmation stays mounted and locked until the wipe settles, so the
// destructive in-flight state is visible instead of only the disabled trigger.
function useWipeAndReseed(
  flow: ReturnType<typeof useLogoutFlow>,
  settle: () => void,
  fail: () => void,
) {
  const trpc = useTRPC();
  return useMutation(
    trpc.dev.wipeAndReseed.mutationOptions({
      onSuccess: () => {
        settle();
        flow.logoutThen("/");
      },
      onError: () => {
        flow.setPending(false);
        fail();
      },
    }),
  );
}

interface ReseedControls {
  readonly resetFailed: boolean;
  readonly resetVariant: ReseedVariant | null;
  readonly requestReseed: (variant: ReseedVariant) => void;
  readonly cancelReseed: () => void;
  readonly confirmReseed: () => void;
}

function useReseed(flow: ReturnType<typeof useLogoutFlow>): ReseedControls {
  const [resetVariant, setResetVariant] = useState<ReseedVariant | null>(null);
  const [resetFailed, setResetFailed] = useState(false);
  const wipeAndReseedMut = useWipeAndReseed(
    flow,
    () => {
      setResetVariant(null);
    },
    () => {
      setResetFailed(true);
    },
  );
  return {
    resetVariant,
    resetFailed,
    requestReseed: (variant: ReseedVariant) => {
      setResetFailed(false);
      setResetVariant(variant);
    },
    cancelReseed: () => {
      setResetVariant(null);
    },
    confirmReseed: () => {
      if (resetVariant === null) return;
      flow.setPending(true);
      setResetFailed(false);
      wipeAndReseedMut.mutate({ variant: resetVariant });
    },
  };
}

export interface DevRoleSwitcherState extends ReseedControls {
  readonly enabled: boolean;
  readonly pending: boolean;
  readonly focusRecoveryToken: number;
  readonly isLoadingUsers: boolean;
  readonly hasUsersError: boolean;
  readonly users: readonly RoleSwitcherUser[];
  readonly switchTo: (identity: DevIdentity) => void;
  readonly logout: () => void;
  readonly retryUsers: () => void;
}

export function useDevRoleSwitcher(): DevRoleSwitcherState {
  const flow = useLogoutFlow();
  const { enabled, usersQ } = useDevUsers();
  const reseed = useReseed(flow);

  return {
    ...reseed,
    enabled,
    pending: flow.pending,
    focusRecoveryToken: flow.focusRecoveryToken,
    isLoadingUsers: usersQ.isLoading,
    hasUsersError: usersQ.error !== null,
    users: usersQ.data ?? [],
    switchTo: (identity) => {
      flow.setPending(true);
      flow.logoutThen(buildDevLoginHref(identity.role, identity.email));
    },
    logout: () => {
      flow.setPending(true);
      flow.logoutThen("/");
    },
    retryUsers: () => {
      void usersQ.refetch().catch(() => undefined);
    },
  };
}
