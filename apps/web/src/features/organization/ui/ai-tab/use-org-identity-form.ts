"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  MAX_FULL_NAME_LENGTH,
  MAX_SHORT_NAME_LENGTH,
  type OrganizationPublic,
  type OrganizationUpdate,
} from "@weeklyreport/shared";
import { type ComponentProps, useRef, useState } from "react";
import { toast } from "sonner";

import { useTranslations } from "../../../../i18n/provider";
import { toastMutationError } from "../../../../shared/lib/errors/mutation-error-message";
import { invalidateAdmin } from "../../../../shared/lib/query/cache-keys";
import { useTRPC } from "../../../../shared/lib/trpc/trpc-context";
import type { LoadProblem } from "../../../../shared/ui/feedback/stale-data/load-problem";
import { revalidateOrgLandingPage } from "../../../../shared/ui/settings/settings-tab";

type IdentityDraft = OrganizationUpdate;

interface SubmittedIdentity {
  readonly baseIdentity: string;
  readonly value: OrganizationPublic;
}

const EMPTY_IDENTITY: IdentityDraft = { shortName: "", fullName: "" };

function useSaveOrgIdentity(onSaved: () => void) {
  const t = useTranslations("adminOrg");
  const trpc = useTRPC();
  const qc = useQueryClient();
  return useMutation(
    trpc.admin.updateOrganization.mutationOptions({
      onSuccess: async () => {
        onSaved();
        invalidateAdmin(qc, trpc);
        toast.success(t("identity.savedToast"));
        await revalidateOrgLandingPage();
      },
      onError: toastMutationError(t("identity.saveFailed")),
    }),
  );
}

function identityKey(value: IdentityDraft | undefined): string | undefined {
  return value ? JSON.stringify([value.shortName, value.fullName]) : undefined;
}

function savedIdentity(
  submitted: SubmittedIdentity | undefined,
  serverIdentity: string | undefined,
): IdentityDraft | undefined {
  return submitted === undefined || submitted.baseIdentity !== serverIdentity
    ? undefined
    : submitted.value;
}

function visibleIdentity(
  draft: IdentityDraft | undefined,
  submitted: SubmittedIdentity | undefined,
  serverIdentity: string | undefined,
  serverValue: IdentityDraft | undefined,
): IdentityDraft {
  return draft ?? savedIdentity(submitted, serverIdentity) ?? serverValue ?? EMPTY_IDENTITY;
}

function canSaveIdentity(
  value: IdentityDraft,
  isPending: boolean,
  isHydrated: boolean,
  loadError: boolean,
): boolean {
  return (
    !isPending &&
    isHydrated &&
    !loadError &&
    value.shortName.trim().length > 0 &&
    value.fullName.trim().length > 0 &&
    value.shortName.length <= MAX_SHORT_NAME_LENGTH &&
    value.fullName.length <= MAX_FULL_NAME_LENGTH
  );
}

function identityChanged(value: IdentityDraft, baseline: IdentityDraft): boolean {
  return (
    value.shortName.trim() !== baseline.shortName.trim() ||
    value.fullName.trim() !== baseline.fullName.trim()
  );
}

interface OrgIdentityFormState {
  shortNameOver: boolean;
  fullNameOver: boolean;
  isSaving: boolean;
  isSaved: boolean;
  /** The first load failed: there is nothing to edit. */
  loadError: boolean;
  /** The organization read itself, for the load error and the stale-data notice. */
  query: ComponentProps<typeof LoadProblem>["query"];
  isLoading: boolean;
  isHydrated: boolean;
  hasChanges: boolean;
  canSave: boolean;
  editShortName: (shortName: string) => void;
  editFullName: (fullName: string) => void;
  save: () => void;
  shortName: string;
  fullName: string;
}

export function useOrgIdentityForm(): OrgIdentityFormState {
  const trpc = useTRPC();
  const orgQuery = useQuery(trpc.admin.getOrganization.queryOptions());
  const [draft, setDraft] = useState<IdentityDraft>();
  const [submitted, setSubmitted] = useState<SubmittedIdentity>();
  const pendingSave = useRef<SubmittedIdentity | null>(null);
  const serverIdentity = identityKey(orgQuery.data);
  const value = visibleIdentity(draft, submitted, serverIdentity, orgQuery.data);
  const baseline = savedIdentity(submitted, serverIdentity) ?? orgQuery.data ?? EMPTY_IDENTITY;
  const hasChanges = identityChanged(value, baseline);
  const updateMutation = useSaveOrgIdentity(() => {
    if (pendingSave.current !== null) setSubmitted(pendingSave.current);
    setDraft(undefined);
  });
  const isHydrated = !orgQuery.isLoading && orgQuery.data !== undefined;
  // A failed refresh keeps the loaded form and what was typed into it.
  const loadError = orgQuery.isError && orgQuery.data === undefined;

  return {
    ...value,
    shortNameOver: value.shortName.length > MAX_SHORT_NAME_LENGTH,
    fullNameOver: value.fullName.length > MAX_FULL_NAME_LENGTH,
    isSaving: updateMutation.isPending,
    isSaved: updateMutation.isSuccess,
    loadError,
    query: orgQuery,
    isLoading: orgQuery.isLoading,
    isHydrated,
    hasChanges,
    canSave: hasChanges && canSaveIdentity(value, updateMutation.isPending, isHydrated, loadError),
    editShortName: (shortName: string) => {
      if (updateMutation.isPending) return;
      updateMutation.reset();
      setSubmitted(undefined);
      setDraft({ shortName, fullName: value.fullName });
    },
    editFullName: (fullName: string) => {
      if (updateMutation.isPending) return;
      updateMutation.reset();
      setSubmitted(undefined);
      setDraft({ shortName: value.shortName, fullName });
    },
    save: () => {
      if (updateMutation.isPending) return;
      const input = {
        shortName: value.shortName.trim(),
        fullName: value.fullName.trim(),
      };
      if (serverIdentity !== undefined) {
        pendingSave.current = { baseIdentity: serverIdentity, value: input };
      }
      updateMutation.mutate(input);
    },
  };
}
