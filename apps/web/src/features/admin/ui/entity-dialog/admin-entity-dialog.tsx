"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@weeklyreport/ui/components/ui/dialog";
import { createContext, type JSX, type ReactNode, useContext, useState } from "react";

import type { AppLocale } from "../../../../i18n/config";
import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { ConfirmationDialog } from "../../../../shared/ui/dialogs/confirmation-dialog";
import { Form } from "../../../../shared/ui/forms/form/form";
import {
  type AdminFieldRefusalField,
  adminRefusedField,
} from "../../model/mutation-reasons/admin-field-refusal";
import { useAdminFormGuard } from "./use-admin-form-guard";

interface AdminFieldError {
  readonly field: AdminFieldRefusalField;
  readonly message: string;
}

const AdminFieldErrorContext = createContext<AdminFieldError | undefined>(undefined);

/** Error of a known server refusal for one field, when the dialog holds one. */
export function useAdminFieldError(field: AdminFieldRefusalField): string | undefined {
  const fieldError = useContext(AdminFieldErrorContext);
  return fieldError?.field === field ? fieldError.message : undefined;
}

interface AdminEntityDialogProps {
  readonly title: string;
  readonly saveLabel: string;
  readonly fieldsLabel?: string | undefined;
  /** Current values; once they differ from the opened ones, every way out asks first. */
  readonly form: object;
  readonly canSave: boolean;
  readonly isSaving: boolean;
  /** Why the server refused the last save; stays until the next attempt. */
  readonly failure?: string | undefined;
  /** True while the last save failed because another administrator changed the row. */
  readonly recordChanged?: boolean | undefined;
  /** Loads the fresh server row into the form; rejects when that read fails. */
  readonly onShowLatest?: (() => Promise<void> | void) | undefined;
  readonly onSave: () => void;
  readonly onClose: () => void;
  /** Fields of the form; they show what is missing only after a save attempt. */
  readonly children: (showErrors: boolean) => ReactNode;
}

interface LatestSelection {
  readonly asking: boolean;
  readonly loading: boolean;
  readonly failure: string | undefined;
  readonly choose: () => void;
  readonly confirm: () => void;
  readonly cancel: () => void;
}

function useLatestSelection(
  isDirty: boolean,
  onShowLatest?: () => Promise<void> | void,
): LatestSelection {
  const t = useTranslations("adminCore");
  const [asking, setAsking] = useState(false);
  const [loading, setLoading] = useState(false);
  const [failure, setFailure] = useState<string | undefined>();

  async function load(): Promise<void> {
    if (!onShowLatest) return;
    setLoading(true);
    setFailure(undefined);
    try {
      await onShowLatest();
    } catch {
      setFailure(t("shell.showLatestFailed"));
    } finally {
      setLoading(false);
    }
  }

  return {
    asking,
    loading,
    failure,
    choose: () => {
      if (loading) return;
      if (isDirty) {
        setAsking(true);
        return;
      }
      void load();
    },
    confirm: () => {
      setAsking(false);
      void load();
    },
    cancel: () => {
      setAsking(false);
    },
  };
}

interface ConflictBannerProps {
  readonly loading: boolean;
  readonly failure: string | undefined;
  readonly onShowLatest: () => void;
  readonly onCancel: () => void;
}

function ConflictBanner({
  loading,
  failure,
  onShowLatest,
  onCancel,
}: ConflictBannerProps): JSX.Element {
  const t = useTranslations("adminCore");
  const common = useTranslations("common");
  return (
    <div
      role="alert"
      className="mb-4 space-y-3 rounded-[var(--radius-sm)] border border-[var(--color-status-at-risk-border)] bg-[var(--color-status-at-risk-bg)] p-3 text-[var(--color-status-at-risk-fg)]"
    >
      <p className="text-sm font-medium">{t("shell.recordChanged")}</p>
      {failure ? <p className="text-compact">{failure}</p> : null}
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" busy={loading} onClick={onShowLatest}>
          {t("shell.showLatest")}
        </Button>
        <Button type="button" variant="ghost" onClick={onCancel} disabled={loading}>
          {common("actions.cancel")}
        </Button>
      </div>
    </div>
  );
}

function fieldErrorOf(failure: string | undefined, locale: AppLocale): AdminFieldError | undefined {
  const field = adminRefusedField(failure, locale);
  return field && failure ? { field, message: failure } : undefined;
}

interface AdminEntityFormProps {
  readonly saveLabel: string;
  readonly fieldsLabel?: string | undefined;
  readonly canSave: boolean;
  readonly isSaving: boolean;
  readonly failure?: string | undefined;
  readonly recordChanged: boolean;
  readonly latest: LatestSelection;
  readonly onRequestClose: () => void;
  readonly onSave: () => void;
  readonly children: (showErrors: boolean) => ReactNode;
}

function AdminEntityForm({
  saveLabel,
  fieldsLabel,
  canSave,
  isSaving,
  failure,
  recordChanged,
  latest,
  onRequestClose,
  onSave,
  children,
}: AdminEntityFormProps): JSX.Element {
  const t = useTranslations("adminCore");
  const common = useTranslations("common");
  const locale = useAppLocale();
  const [showErrors, setShowErrors] = useState(false);
  // The mutation outlives this window, so an old refusal must not greet a new form.
  const [sent, setSent] = useState(false);
  const fieldError = sent && !recordChanged ? fieldErrorOf(failure, locale) : undefined;
  return (
    <Form
      className="contents"
      onSubmit={() => {
        setShowErrors(!canSave);
        if (!canSave || isSaving) return;
        setSent(true);
        onSave();
      }}
    >
      <DialogBody>
        {recordChanged ? (
          <ConflictBanner
            loading={latest.loading}
            failure={latest.failure}
            onShowLatest={latest.choose}
            onCancel={onRequestClose}
          />
        ) : null}
        <fieldset disabled={isSaving} aria-label={fieldsLabel} className="min-w-0 space-y-4">
          <AdminFieldErrorContext value={fieldError}>{children(showErrors)}</AdminFieldErrorContext>
        </fieldset>
      </DialogBody>
      {recordChanged ? null : (
        <DialogFooter>
          {sent && failure && !fieldError ? (
            <p role="alert" className="w-full text-sm text-destructive">
              {failure}
            </p>
          ) : null}
          <Button type="button" variant="outline" onClick={onRequestClose} disabled={isSaving}>
            {common("actions.cancel")}
          </Button>
          <Button type="submit" busy={isSaving} data-interaction-effect="mutation-required">
            {isSaving ? t("shell.saving") : saveLabel}
          </Button>
        </DialogFooter>
      )}
    </Form>
  );
}

/** Shared window of the admin catalogue: one form with Cancel and Save. */
export function AdminEntityDialog({
  title,
  saveLabel,
  fieldsLabel,
  form,
  canSave,
  isSaving,
  failure,
  recordChanged = false,
  onShowLatest,
  onSave,
  onClose,
  children,
}: AdminEntityDialogProps): JSX.Element {
  const t = useTranslations("adminCore");
  const { requestClose, discardDialog, isDirty } = useAdminFormGuard({ form, isSaving, onClose });
  const latest = useLatestSelection(isDirty, onShowLatest);

  return (
    <>
      <Dialog open onOpenChange={(open) => !open && requestClose()}>
        <DialogContent
          size="sm"
          pending={isSaving}
          overlayTestId="crud-sheet"
          aria-describedby={undefined}
        >
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
          </DialogHeader>
          <AdminEntityForm
            saveLabel={saveLabel}
            fieldsLabel={fieldsLabel}
            canSave={canSave}
            isSaving={isSaving}
            failure={failure}
            recordChanged={recordChanged}
            latest={latest}
            onRequestClose={requestClose}
            onSave={onSave}
          >
            {children}
          </AdminEntityForm>
        </DialogContent>
      </Dialog>
      {discardDialog}
      <ConfirmationDialog
        open={latest.asking}
        title={t("shell.showLatestConfirmTitle")}
        description={t("shell.showLatestConfirmDescription")}
        confirmLabel={t("shell.showLatest")}
        cancelLabel={t("shell.keepEditing")}
        isPending={latest.loading}
        onConfirm={latest.confirm}
        onClose={latest.cancel}
      />
    </>
  );
}

/** Text for a required field that is still empty after a save attempt. */
export function useMissingValue(showErrors: boolean): (value: string | null) => string | undefined {
  const t = useTranslations("adminCore");
  return (value) => (showErrors && !value?.trim() ? t("shell.requiredField") : undefined);
}
