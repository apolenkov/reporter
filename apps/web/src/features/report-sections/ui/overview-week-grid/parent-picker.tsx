"use client";

import { Select } from "@weeklyreport/ui/components/ui/forms/controls";
import { Field } from "@weeklyreport/ui/components/ui/forms/field";
import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { useFormKeys } from "../../../../shared/lib/keyboard/form-keys";
import type {
  ParentActivityOption,
  RecordParent,
} from "../../model/lead-submit-readiness/record-parent";
import type { Product } from "../../model/status-overview-next-step/types";

type ResolvedRecordParentKind = Exclude<RecordParent["kind"], "unresolved">;

interface ParentPickerProps {
  readonly id: string;
  readonly value: RecordParent;
  readonly error?: string | undefined;
  readonly products: readonly Product[];
  // kind drives stage required (product) vs forbidden (activity). Omit for product-only.
  readonly activities?: readonly ParentActivityOption[];
  readonly onChange: (parent: RecordParent) => void;
}

const OPTION_SEP = ":";
const UNRESOLVED_VALUE = "unresolved:";

function encodeParent(parent: RecordParent): string {
  return parent.kind === "unresolved"
    ? UNRESOLVED_VALUE
    : `${parent.kind}${OPTION_SEP}${parent.id}`;
}

type ParentOptions = Required<Pick<ParentPickerProps, "products" | "activities">>;

// The value only means a parent when its id actually exists in the option
// list — anything else is an explicit absence, never a coerced product.
function listedParent(
  kind: string,
  id: string,
  { products, activities }: ParentOptions,
): RecordParent {
  if (kind === "product" && products.some((p) => p.id === id)) {
    return { kind: "product", id };
  }
  if (kind === "activity" && activities.some((a) => a.id === id)) {
    return { kind: "activity", id };
  }
  return { kind: "unresolved" };
}

function decodeParent(raw: string, options: ParentOptions): RecordParent {
  if (raw === UNRESOLVED_VALUE) return { kind: "unresolved" };
  const sep = raw.indexOf(OPTION_SEP);
  if (sep === -1) return { kind: "unresolved" };
  return listedParent(raw.slice(0, sep), raw.slice(sep + 1), options);
}

// Option values carry the parent kind so the XOR survives the round trip
// through the DOM's string-only value.
function ParentOptionGroup({
  label,
  kind,
  options,
}: {
  readonly label: string;
  readonly kind: ResolvedRecordParentKind;
  readonly options: readonly { readonly id: string; readonly name: string }[];
}) {
  return (
    <optgroup label={label}>
      {options.map((option) => (
        <option key={option.id} value={encodeParent({ kind, id: option.id })}>
          {option.name}
        </option>
      ))}
    </optgroup>
  );
}

function ParentChoices({
  isUnresolved,
  products,
  activities,
}: ParentOptions & { readonly isUnresolved: boolean }) {
  const t = useTranslations("leadOverview");
  return (
    <>
      {isUnresolved && (
        <option value={UNRESOLVED_VALUE} disabled>
          {t("pk.sp")}
        </option>
      )}
      {products.length > 0 && (
        <ParentOptionGroup label={t("sh.ps")} kind="product" options={products} />
      )}
      {activities.length > 0 && (
        <ParentOptionGroup label={t("sh.as")} kind="activity" options={activities} />
      )}
    </>
  );
}

// An unresolved parent with options must stay selectable so the user can
// resolve it; an empty picker is disabled, and a resolved sole option is
// locked (no alternative to switch to).
function isPickerLocked(isUnresolved: boolean, totalOptions: number): boolean {
  return totalOptions === 0 || (!isUnresolved && totalOptions <= 1);
}

function ParentSelect({
  id,
  value,
  error,
  products,
  activities,
  onChange,
}: ParentPickerProps & ParentOptions) {
  const onKeyDown = useFormKeys();
  const isUnresolved = value.kind === "unresolved";
  return (
    <Select
      id={id}
      value={encodeParent(value)}
      aria-invalid={error ? "true" : "false"}
      onKeyDown={onKeyDown}
      onChange={(e) => {
        onChange(decodeParent(e.target.value, { products, activities }));
      }}
      disabled={isPickerLocked(isUnresolved, products.length + activities.length)}
    >
      <ParentChoices {...{ isUnresolved, products, activities }} />
    </Select>
  );
}

export function ParentPicker({
  id,
  value,
  error,
  products,
  activities = [],
  onChange,
}: ParentPickerProps): JSX.Element {
  const t = useTranslations("leadOverview");
  const label = activities.length > 0 ? t("pk.p") : t("sh.p");
  return (
    <Field id={id} label={label} error={error}>
      <ParentSelect {...{ id, value, error, products, activities, onChange }} />
    </Field>
  );
}
