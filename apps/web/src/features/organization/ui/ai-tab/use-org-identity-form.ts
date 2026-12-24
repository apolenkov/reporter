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
import type { TRPCMutationResult, TRPCProxy } from "../../../../shared/lib/trpc/trpc";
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

interface IdentitySources {
  readonly draft: IdentityDraft | undefined;
  readonly submitted: SubmittedIdentity | undefined;
  readonly serverIdentity: string | undefined;
  readonly serverValue: IdentityDraft | undefined;
}

function visibleIdentity({
  draft,
  submitted,
  serverIdentity,
  serverValue,
}: IdentitySources): IdentityDraft {
  return draft ?? savedIdentity(submitted, serverIdentity) ?? serverValue ?? EMPTY_IDENTITY;
}

interface IdentityReadState {
  readonly isPending: boolean;
  readonly isHydrated: boolean;
  readonly loadError: boolean;
}

function canSaveIdentity(
  value: IdentityDraft,
  { isPending, isHydrated, loadError }: IdentityReadState,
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

type SaveMutation = TRPCMutationResult<TRPCProxy["admin"]["updateOrganization"]>;

interface IdentityActions {
  readonly editShortName: (shortName: string) => void;
  readonly editFullName: (fullName: string) => void;
}

interface IdentityEditing {
  readonly value: IdentityDraft;
  readonly updateMutation: SaveMutation;
  readonly setDraft: (draft: IdentityDraft) => void;
  readonly setSubmitted: (submitted: undefined) => void;
}

// Nothing is edited while a save is in flight.
function identityActions(editing: IdentityEditing): IdentityActions {
  const { value, updateMutation } = editing;
  const edit = (draft: IdentityDraft) => {
    if (updateMutation.isPending) return;
    updateMutation.reset();
    editing.setSubmitted(undefined);
    editing.setDraft(draft);
  };
  return {
    editShortName: (shortName) => {
      edit({ shortName, fullName: value.fullName });
    },
    editFullName: (fullName) => {
      edit({ shortName: value.shortName, fullName });
    },
  };
}

interface OutgoingIdentity {
  readonly value: IdentityDraft;
  readonly serverIdentity: string | undefined;
}

// The sent value stays on screen until the server read catches up with it.
function outgoingIdentity({ value, serverIdentity }: OutgoingIdentity) {
  const input = { shortName: value.shortName.trim(), fullName: value.fullName.trim() };
  const submitted =
    serverIdentity === undefined ? null : { baseIdentity: serverIdentity, value: input };
  return { input, submitted };
}

function useIdentityEditing() {
  const trpc = useTRPC();
  const orgQuery = useQuery(trpc.admin.getOrganization.queryOptions());
  const [draft, setDraft] = useState<IdentityDraft>();
  const [submitted, setSubmitted] = useState<SubmittedIdentity>();
  const pendingSave = useRef<SubmittedIdentity | null>(null);
  const serverIdentity = identityKey(orgQuery.data);
  const serverValue = orgQuery.data;
  const value = visibleIdentity({ draft, submitted, serverIdentity, serverValue });
  const baseline = savedIdentity(submitted, serverIdentity) ?? orgQuery.data ?? EMPTY_IDENTITY;
  const updateMutation = useSaveOrgIdentity(() => {
    if (pendingSave.current !== null) setSubmitted(pendingSave.current);
    setDraft(undefined);
  });
  const save = () => {
    if (updateMutation.isPending) return;
    const { input, submitted: sent } = outgoingIdentity({ value, serverIdentity });
    if (sent !== null) pendingSave.current = sent;
    updateMutation.mutate(input);
  };
  const edits = identityActions({ value, updateMutation, setDraft, setSubmitted });
  const actions = { ...edits, save };

  return { orgQuery, value, baseline, updateMutation, actions };
}

export function useOrgIdentityForm(): OrgIdentityFormState {
  const { orgQuery, value, baseline, updateMutation, actions } = useIdentityEditing();
  const hasChanges = identityChanged(value, baseline);
  const isHydrated = !orgQuery.isLoading && orgQuery.data !== undefined;
  // A failed refresh keeps the loaded form and what was typed into it.
  const loadError = orgQuery.isError && orgQuery.data === undefined;
  const read = { isPending: updateMutation.isPending, isHydrated, loadError };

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
    canSave: hasChanges && canSaveIdentity(value, read),
    ...actions,
  };
}
