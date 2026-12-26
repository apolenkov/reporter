"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";

import { getScalarSearchParam } from "./scalar-search-param";

export interface UrlFilterField<K extends string = string> {
  readonly name: K;
  readonly param: string;
  readonly fallback: string;
  readonly allowedValues?: readonly string[];
}

export interface UrlFilters<K extends string> {
  readonly values: Readonly<Record<K, string>>;
  readonly setFilter: (name: K, value: string) => void;
  readonly resetFilters: (overrides?: Partial<Record<K, string>>) => void;
}

interface PendingValues<K extends string> {
  readonly source: string;
  readonly values: Readonly<Record<K, string>>;
}

function acceptedValue(field: UrlFilterField, candidate: string): string {
  if (field.allowedValues && !field.allowedValues.includes(candidate)) return field.fallback;
  return candidate;
}

function isComplete<K extends string>(
  fields: readonly UrlFilterField<K>[],
  values: Partial<Record<K, string>>,
): values is Record<K, string> {
  return fields.every((field) => typeof values[field.name] === "string");
}

function readValues<K extends string>(
  fields: readonly UrlFilterField<K>[],
  source: string,
): Record<K, string> {
  const params = new URLSearchParams(source);
  const values: Partial<Record<K, string>> = {};
  for (const field of fields) {
    const raw = getScalarSearchParam(params, field.param);
    values[field.name] = raw === null ? field.fallback : acceptedValue(field, raw);
  }
  if (!isComplete(fields, values)) throw new Error("Incomplete URL filter values");
  return values;
}

function buildQuery<K extends string>(
  fields: readonly UrlFilterField<K>[],
  source: string,
  values: Readonly<Record<K, string>>,
): string {
  const params = new URLSearchParams(source);
  for (const field of fields) {
    const candidate = values[field.name];
    const accepted = acceptedValue(field, candidate);
    if (accepted === field.fallback) params.delete(field.param);
    else params.set(field.param, accepted);
  }
  return params.toString();
}

/** Values read from the URL, kept while a write to this source is pending. */
function usePendingValues<K extends string>(
  fields: readonly UrlFilterField<K>[],
  source: string,
): [Record<K, string>, (nextValues: Readonly<Record<K, string>>) => void] {
  const [pending, setPending] = useState<PendingValues<K> | null>(null);
  const [seenSource, setSeenSource] = useState(source);
  const sourceChanged = seenSource !== source;
  if (sourceChanged) {
    setSeenSource(source);
    setPending(null);
  }
  const values =
    !sourceChanged && pending?.source === source ? pending.values : readValues(fields, source);
  const markPending = (nextValues: Readonly<Record<K, string>>): void => {
    setPending({ source, values: nextValues });
  };
  return [values, markPending];
}

// A reset can include inactive rows even when a fresh visit starts on active rows.
function resetValues<K extends string>(
  fields: readonly UrlFilterField<K>[],
  overrides: Partial<Record<K, string>>,
): Record<K, string> {
  const next = readValues(fields, "");
  for (const field of fields) {
    const value = overrides[field.name];
    if (value !== undefined) next[field.name] = acceptedValue(field, value);
  }
  return next;
}

// Tab filters live in the page URL under tab-scoped names; values outside a
// field's allowed set are ignored and fall back to the field default.
export function useUrlFilters<K extends string>(
  fields: readonly UrlFilterField<K>[],
): UrlFilters<K> {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const source = searchParams.toString();
  const [values, markPending] = usePendingValues(fields, source);

  const apply = (nextValues: Readonly<Record<K, string>>): void => {
    const query = buildQuery(fields, source, nextValues);
    const suffix = query === "" ? "" : `?${query}`;
    markPending(nextValues);
    router.replace(`${pathname}${suffix}`, { scroll: false });
  };

  const setFilter = (name: K, value: string): void => {
    const field = fields.find((candidate) => candidate.name === name);
    if (field === undefined) return;
    apply({ ...values, [name]: acceptedValue(field, value) });
  };

  const resetFilters = (overrides: Partial<Record<K, string>> = {}): void => {
    apply(resetValues(fields, overrides));
  };

  return { values, setFilter, resetFilters };
}
