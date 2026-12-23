"use client";

import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import type { AdminProductView } from "../../model/admin-types/admin-types";
import { changeGroupProduct, type GroupFormData } from "../../model/admin-types/group-form";
import { type OwningGroup, useGroupProducts } from "../products-tab/use-group-products";

// The choice lives in the group form: nothing reaches the server before Save,
// so Cancel leaves the group's products as they were.
interface GroupProductsFormProps {
  readonly form: GroupFormData;
  readonly onFormChange: (form: GroupFormData) => void;
}

const HINT_CLASS = "block text-compact text-[var(--color-muted-foreground)]";
const PRODUCTS_LOAD_ERROR_KEY = "groups.productsLoadError" as const;

// Product name plus the reason its checkbox is disabled, if any. The hints
// carry the id the checkbox points at through aria-describedby.
function ProductRowLabel({
  name,
  disabled,
  hintId,
  lockedHint,
  attachedError,
  ownershipLoading,
  ownershipError,
}: {
  readonly name: string;
  readonly disabled: boolean;
  readonly hintId: string;
  readonly lockedHint: string | undefined;
  readonly attachedError: boolean;
  readonly ownershipLoading: boolean;
  readonly ownershipError: boolean;
}) {
  const t = useTranslations("adminCore");
  return (
    <span className="min-w-0">
      {/* The reason stays readable; only the name looks unavailable. */}
      <span className={disabled ? "opacity-(--opacity-disabled)" : undefined}>{name}</span>
      {(lockedHint || attachedError || ownershipLoading || ownershipError) && (
        <span id={hintId} className={HINT_CLASS}>
          {lockedHint && <span className="block">{lockedHint}</span>}
          {lockedHint && (attachedError || ownershipLoading || ownershipError) && " "}
          {attachedError && (
            <span className="block text-compact text-[var(--color-destructive)]">
              {t(PRODUCTS_LOAD_ERROR_KEY)}
            </span>
          )}
          {attachedError && (ownershipLoading || ownershipError) && " "}
          {ownershipLoading && <span className="block">{t("groups.productsChecking")}</span>}
          {ownershipLoading && ownershipError && " "}
          {ownershipError && (
            <span className="block text-compact text-[var(--color-destructive)]">
              {t("groups.productsOwnershipError")}
            </span>
          )}
        </span>
      )}
    </span>
  );
}

interface ProductToggleRowProps {
  readonly product: AdminProductView;
  readonly groupId: string;
  readonly checked: boolean;
  readonly owningGroup: OwningGroup | undefined;
  readonly attachedError: boolean;
  readonly ownershipLoading: boolean;
  readonly ownershipError: boolean;
  readonly onToggle: (productId: string, nextChecked: boolean) => void;
}

function isLockedByOtherGroup(
  owningGroup: OwningGroup | undefined,
  groupId: string,
  checked: boolean,
): boolean {
  return Boolean(owningGroup && owningGroup.id !== groupId && !checked);
}

function describedByHint(hintId: string, hasHint: boolean): string | undefined {
  return hasHint ? hintId : undefined;
}

// A product has exactly one owning group — other-group products show locked.
function ProductToggleRow({
  product,
  groupId,
  checked,
  owningGroup,
  attachedError,
  ownershipLoading,
  ownershipError,
  onToggle,
}: ProductToggleRowProps) {
  const t = useTranslations("adminCore");
  const lockedByOtherGroup = isLockedByOtherGroup(owningGroup, groupId, checked);
  const lockedHint =
    lockedByOtherGroup && owningGroup
      ? t("groups.productsAlreadyAttached", { name: owningGroup.name })
      : undefined;
  const hintId = `group-product-hint-${product.id}`;
  // Failed reads must not present products as free-to-attach.
  const disabled = attachedError || lockedByOtherGroup || ownershipLoading || ownershipError;

  return (
    <li>
      <label
        className={[
          "flex items-start gap-2 rounded-sm px-1 py-0.5 text-sm text-[var(--color-foreground)] hover:bg-[var(--color-muted)]",
          disabled ? "cursor-not-allowed" : "cursor-pointer",
        ].join(" ")}
      >
        <input
          type="checkbox"
          checked={checked}
          disabled={disabled}
          onChange={(e) => onToggle(product.id, e.target.checked)}
          aria-label={t("groups.productsToggleAria", { name: product.name })}
          aria-describedby={describedByHint(
            hintId,
            lockedByOtherGroup || attachedError || ownershipLoading || ownershipError,
          )}
          className="h-4 w-4 rounded border-[var(--color-border)] text-[var(--color-brand-accent)] focus:ring-2 focus:ring-[var(--color-ring)]"
        />
        <ProductRowLabel
          name={product.name}
          disabled={disabled}
          hintId={hintId}
          lockedHint={lockedHint}
          attachedError={attachedError}
          ownershipLoading={ownershipLoading}
          ownershipError={ownershipError}
        />
      </label>
    </li>
  );
}

function ProductToggleList({
  groupId,
  products,
  attachedIds,
  productChanges,
  owningGroupByProductId,
  attachedError,
  ownershipLoading,
  ownershipError,
  onToggle,
}: {
  readonly groupId: string;
  readonly products: readonly AdminProductView[];
  readonly attachedIds: ReadonlySet<string>;
  readonly productChanges: GroupFormData["productChanges"];
  readonly owningGroupByProductId: ReadonlyMap<string, OwningGroup>;
  readonly attachedError: boolean;
  readonly ownershipLoading: boolean;
  readonly ownershipError: boolean;
  readonly onToggle: (productId: string, nextChecked: boolean) => void;
}) {
  return (
    <ul className="max-h-40 space-y-1 overflow-y-auto pr-1" data-testid="group-products-list">
      {products.map((product) => (
        <ProductToggleRow
          key={product.id}
          product={product}
          groupId={groupId}
          checked={productChanges[product.id] ?? attachedIds.has(product.id)}
          owningGroup={owningGroupByProductId.get(product.id)}
          attachedError={attachedError}
          ownershipLoading={ownershipLoading}
          ownershipError={ownershipError}
          onToggle={onToggle}
        />
      ))}
    </ul>
  );
}

function GroupProductsContent({
  groupId,
  state,
  form,
  onFormChange,
}: GroupProductsFormProps & {
  readonly groupId: string;
  readonly state: ReturnType<typeof useGroupProducts>;
}): JSX.Element {
  const t = useTranslations("adminCore");
  if (state.attachedLoading) {
    return (
      <div
        className="py-1 text-compact text-[var(--color-muted-foreground)]"
        data-testid="group-products-loading"
        role="status"
        aria-busy="true"
        aria-label={t("groups.productsLoadingAria")}
      >
        {t("groups.productsLoading")}
      </div>
    );
  }
  if (state.attachedError && state.visibleProducts.length === 0) {
    return (
      <div
        className="py-1 text-compact text-[var(--color-destructive)]"
        role="alert"
        aria-label={t(PRODUCTS_LOAD_ERROR_KEY)}
      >
        {t(PRODUCTS_LOAD_ERROR_KEY)}
      </div>
    );
  }
  if (state.visibleProducts.length === 0) {
    return (
      <div className="py-1 text-compact text-[var(--color-muted-foreground)]">
        {t("groups.productsEmpty")}
      </div>
    );
  }
  return (
    <ProductToggleList
      groupId={groupId}
      products={state.visibleProducts}
      attachedIds={state.attachedIds}
      productChanges={form.productChanges}
      owningGroupByProductId={state.owningGroupByProductId}
      attachedError={state.attachedError}
      ownershipLoading={state.ownershipLoading}
      ownershipError={state.ownershipError}
      onToggle={(productId, attached) =>
        onFormChange(
          changeGroupProduct(form, productId, {
            attached,
            savedAttached: state.attachedIds.has(productId),
          }),
        )
      }
    />
  );
}

export function GroupProductsEditor({
  groupId,
  products,
  form,
  onFormChange,
}: GroupProductsFormProps & {
  readonly groupId: string;
  readonly products: readonly AdminProductView[];
}): JSX.Element {
  const t = useTranslations("adminCore");
  const state = useGroupProducts({ groupId, products });

  return (
    <fieldset
      className="rounded-[var(--radius-sm)] border border-[var(--color-border)] p-3"
      data-testid="group-products-editor"
    >
      <legend className="px-1 text-sm font-medium text-[var(--color-foreground)]">
        {t("groups.productsLegend")}
      </legend>
      <p className="mb-2 text-compact text-[var(--color-muted-foreground)]">
        {t("groups.productsDescription")}
      </p>
      <GroupProductsContent
        groupId={groupId}
        state={state}
        form={form}
        onFormChange={onFormChange}
      />
    </fieldset>
  );
}
