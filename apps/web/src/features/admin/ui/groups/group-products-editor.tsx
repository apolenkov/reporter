"use client";

import { Checkbox } from "@weeklyreport/ui/components/ui/forms/controls";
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

interface LabelState {
  readonly lockedHint: string | undefined;
  readonly attachedError: boolean;
  readonly ownershipLoading: boolean;
  readonly ownershipError: boolean;
}

function ReadHints({ lockedHint, attachedError, ownershipLoading, ownershipError }: LabelState) {
  const t = useTranslations("adminCore");
  return (
    <>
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
    </>
  );
}

function hasHints(state: LabelState): boolean {
  const readProblem = state.attachedError || state.ownershipLoading || state.ownershipError;
  return state.lockedHint !== undefined || readProblem;
}

// Product name plus the reason its checkbox is disabled, if any. The hints
// carry the id the checkbox points at through aria-describedby.
function ProductRowLabel(
  props: LabelState & {
    readonly name: string;
    readonly disabled: boolean;
    readonly hintId: string;
  },
) {
  return (
    <span className="min-w-0">
      {/* The reason stays readable; only the name looks unavailable. */}
      <span className={props.disabled ? "opacity-(--opacity-disabled)" : undefined}>
        {props.name}
      </span>
      {hasHints(props) && (
        <span id={props.hintId} className={HINT_CLASS}>
          <ReadHints {...props} />
        </span>
      )}
    </span>
  );
}

interface ProductReadState {
  readonly attachedError: boolean;
  readonly ownershipLoading: boolean;
  readonly ownershipError: boolean;
}

interface ProductToggleRowProps extends ProductReadState {
  readonly product: AdminProductView;
  readonly groupId: string;
  readonly checked: boolean;
  readonly owningGroup: OwningGroup | undefined;
  readonly onToggle: (productId: string, nextChecked: boolean) => void;
}

function isLockedByOtherGroup(
  owningGroup: OwningGroup | undefined,
  groupId: string,
  checked: boolean,
): boolean {
  return Boolean(owningGroup && owningGroup.id !== groupId && !checked);
}

// A product has exactly one owning group — other-group products show locked.
function useProductRowState(props: ProductToggleRowProps) {
  const t = useTranslations("adminCore");
  const { owningGroup, groupId, checked, attachedError, ownershipLoading } = props;
  const lockedByOtherGroup = isLockedByOtherGroup(owningGroup, groupId, checked);
  const lockedHint =
    lockedByOtherGroup && owningGroup
      ? t("groups.productsAlreadyAttached", { name: owningGroup.name })
      : undefined;
  // Failed reads must not present products as free-to-attach.
  const unread = attachedError || ownershipLoading || props.ownershipError;
  return {
    lockedHint,
    disabled: lockedByOtherGroup || unread,
    hinted: lockedByOtherGroup || unread,
  };
}

function rowClass(disabled: boolean): string {
  return [
    "flex items-start gap-2 rounded-sm px-1 py-0.5 text-sm text-[var(--color-foreground)] hover:bg-[var(--color-muted)]",
    disabled ? "cursor-not-allowed" : "cursor-pointer",
  ].join(" ");
}

function ProductToggleRow(props: ProductToggleRowProps) {
  const t = useTranslations("adminCore");
  const { product, checked, onToggle } = props;
  const { lockedHint, disabled, hinted } = useProductRowState(props);
  const hintId = `group-product-hint-${product.id}`;

  return (
    <li>
      <label className={rowClass(disabled)}>
        <Checkbox
          checked={checked}
          disabled={disabled}
          onChange={(e) => {
            onToggle(product.id, e.target.checked);
          }}
          aria-label={t("groups.productsToggleAria", { name: product.name })}
          aria-describedby={hinted ? hintId : undefined}
        />
        <ProductRowLabel
          {...props}
          name={product.name}
          disabled={disabled}
          hintId={hintId}
          lockedHint={lockedHint}
        />
      </label>
    </li>
  );
}

interface ProductToggleListProps extends ProductReadState {
  readonly groupId: string;
  readonly products: readonly AdminProductView[];
  readonly attachedIds: ReadonlySet<string>;
  readonly productChanges: GroupFormData["productChanges"];
  readonly owningGroupByProductId: ReadonlyMap<string, OwningGroup>;
  readonly onToggle: (productId: string, nextChecked: boolean) => void;
}

function ProductToggleList(props: ProductToggleListProps) {
  const { products, attachedIds, productChanges, owningGroupByProductId } = props;
  return (
    <ul className="max-h-40 space-y-1 overflow-y-auto pr-1" data-testid="group-products-list">
      {products.map((product) => (
        <ProductToggleRow
          key={product.id}
          product={product}
          groupId={props.groupId}
          checked={productChanges[product.id] ?? attachedIds.has(product.id)}
          owningGroup={owningGroupByProductId.get(product.id)}
          attachedError={props.attachedError}
          ownershipLoading={props.ownershipLoading}
          ownershipError={props.ownershipError}
          onToggle={props.onToggle}
        />
      ))}
    </ul>
  );
}

type GroupProductsState = ReturnType<typeof useGroupProducts>;

function ProductsLoading() {
  const t = useTranslations("adminCore");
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

function NoProducts({ failed }: { readonly failed: boolean }) {
  const t = useTranslations("adminCore");
  if (failed) {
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
  return (
    <div className="py-1 text-compact text-[var(--color-muted-foreground)]">
      {t("groups.productsEmpty")}
    </div>
  );
}

function toggleInForm(
  { form, onFormChange }: GroupProductsFormProps,
  savedIds: ReadonlySet<string>,
) {
  return (productId: string, attached: boolean): void => {
    onFormChange(
      changeGroupProduct(form, productId, { attached, savedAttached: savedIds.has(productId) }),
    );
  };
}

function GroupProductsContent({
  groupId,
  state,
  form,
  onFormChange,
}: GroupProductsFormProps & {
  readonly groupId: string;
  readonly state: GroupProductsState;
}): JSX.Element {
  if (state.attachedLoading) return <ProductsLoading />;
  if (state.visibleProducts.length === 0) return <NoProducts failed={state.attachedError} />;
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
      onToggle={toggleInForm({ form, onFormChange }, state.attachedIds)}
    />
  );
}

interface GroupProductsEditorProps extends GroupProductsFormProps {
  readonly groupId: string;
  readonly products: readonly AdminProductView[];
}

export function GroupProductsEditor({
  groupId,
  products,
  form,
  onFormChange,
}: GroupProductsEditorProps): JSX.Element {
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
