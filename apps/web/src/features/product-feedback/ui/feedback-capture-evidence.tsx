"use client";

import Image from "next/image";
import type { JSX } from "react";

import { useTranslations } from "../../../i18n/provider";

export interface FeedbackCaptureItem {
  readonly viewport: string;
  readonly screenshotUrl?: string | null | undefined;
  readonly screenshotRegion?:
    | {
        readonly xPct: number;
        readonly yPct: number;
        readonly wPct: number;
        readonly hPct: number;
      }
    | null
    | undefined;
  readonly diagnostics?:
    | {
        readonly console: readonly {
          readonly level: string;
          readonly message: string;
          readonly timestamp: string;
        }[];
        readonly network: readonly {
          readonly method: string;
          readonly status: number;
          readonly url: string;
          readonly timestamp: string;
        }[];
      }
    | null
    | undefined;
}

const PERCENT = 100;
const FALLBACK_VIEWPORT_WIDTH = 1280;
const FALLBACK_VIEWPORT_HEIGHT = 720;
// Admitted captures are already bounded by the shared diagnostics schema
// (50 console / 20 network entries); the renderer preserves every entry.

function captureDimensions(viewport: string): {
  readonly width: number;
  readonly height: number;
} {
  const fallback = {
    width: FALLBACK_VIEWPORT_WIDTH,
    height: FALLBACK_VIEWPORT_HEIGHT,
  };
  const match = /^(\d+)x(\d+)$/.exec(viewport);
  if (!match) return fallback;
  const width = Number(match[1]);
  const height = Number(match[2]);
  // Fall back only for unparseable or zero-area dimensions (a 0-width or
  // 0-height screenshot renders nothing in the card); every valid finite
  // positive size, including 5K and larger captures, is preserved as stored.
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width < 1 || height < 1) {
    return fallback;
  }
  return { width, height };
}

function CaptureScreenshot({ item }: { readonly item: FeedbackCaptureItem }) {
  const t = useTranslations("headFeedback");
  const region = item.screenshotRegion;
  const dimensions = captureDimensions(item.viewport);
  return (
    <div className="relative overflow-hidden rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-muted)]">
      <Image
        alt={t("evidence.screenshotAlt")}
        className="block h-auto w-full"
        height={dimensions.height}
        src={item.screenshotUrl ?? ""}
        unoptimized
        width={dimensions.width}
      />
      {region ? (
        <span
          aria-label={t("evidence.annotatedRegionAria")}
          className="pointer-events-none absolute border-2 border-[var(--color-warning)] bg-[var(--color-warning)]/15 ring-1 ring-[var(--color-primary-foreground)]/90"
          role="img"
          style={{
            height: `${region.hPct * PERCENT}%`,
            left: `${region.xPct * PERCENT}%`,
            top: `${region.yPct * PERCENT}%`,
            width: `${region.wPct * PERCENT}%`,
          }}
        />
      ) : null}
    </div>
  );
}

// Collision-safe key for one diagnostics row: the JSON tuple of the row's
// content plus its per-content occurrence count. Tuple encoding (not string
// concatenation) keeps identical duplicates distinct without colliding with
// a message that literally ends in a suffix like "#1", and without
// array-index keys.
function diagnosticKey(seen: Map<string, number>, parts: readonly (string | number)[]): string {
  const base = JSON.stringify(parts);
  const occurrence = seen.get(base) ?? 0;
  seen.set(base, occurrence + 1);
  return JSON.stringify([...parts, occurrence]);
}

type Diagnostics = NonNullable<FeedbackCaptureItem["diagnostics"]>;

interface CountsProps {
  readonly viewport: string;
  readonly consoleCount: number;
  readonly networkCount: number;
}

function DiagnosticCounts({ viewport, consoleCount, networkCount }: CountsProps) {
  const t = useTranslations("headFeedback");
  return (
    <div className="grid grid-cols-3 gap-2">
      {(
        [
          ["viewport", t("evidence.viewport"), viewport],
          ["console", t("evidence.console"), consoleCount],
          ["network", t("evidence.network"), networkCount],
        ] as const
      ).map(([key, label, value]) => (
        <span className="rounded-lg border border-[var(--color-border)] px-2 py-2" key={key}>
          {label}
          <br />
          <strong className="text-[var(--color-foreground)]">{value}</strong>
        </span>
      ))}
    </div>
  );
}

function ConsoleEntries({ entries }: { readonly entries: Diagnostics["console"] }) {
  const t = useTranslations("headFeedback");
  const seen = new Map<string, number>();
  return (
    <details className="rounded-lg border border-[var(--color-border)] p-3">
      <summary className="font-medium text-[var(--color-foreground)]">
        {t("evidence.consoleDiagnostics")}
      </summary>
      <ul className="mt-2 space-y-2">
        {entries.map((entry) => (
          <li
            className="break-words font-mono"
            key={diagnosticKey(seen, [entry.timestamp, entry.level, entry.message])}
          >
            [{entry.level}] {entry.message}
          </li>
        ))}
      </ul>
    </details>
  );
}

function NetworkEntries({ entries }: { readonly entries: Diagnostics["network"] }) {
  const t = useTranslations("headFeedback");
  const seen = new Map<string, number>();
  return (
    <details className="rounded-lg border border-[var(--color-border)] p-3">
      <summary className="font-medium text-[var(--color-foreground)]">
        {t("evidence.failedNetwork")}
      </summary>
      <ul className="mt-2 space-y-2">
        {entries.map((entry) => (
          <li
            className="break-all font-mono"
            key={diagnosticKey(seen, [entry.timestamp, entry.method, entry.status, entry.url])}
          >
            {entry.method} {entry.status} {entry.url}
          </li>
        ))}
      </ul>
    </details>
  );
}

function CaptureDiagnostics({ item }: { readonly item: FeedbackCaptureItem }) {
  const consoleEntries = item.diagnostics?.console ?? [];
  const networkEntries = item.diagnostics?.network ?? [];
  return (
    <div className="space-y-3 text-xs text-[var(--color-muted-foreground)]">
      <DiagnosticCounts
        viewport={item.viewport}
        consoleCount={consoleEntries.length}
        networkCount={networkEntries.length}
      />
      {consoleEntries.length > 0 ? <ConsoleEntries entries={consoleEntries} /> : null}
      {networkEntries.length > 0 ? <NetworkEntries entries={networkEntries} /> : null}
    </div>
  );
}

export function FeedbackCaptureEvidence({
  item,
}: {
  readonly item: FeedbackCaptureItem;
}): JSX.Element {
  const t = useTranslations("headFeedback");
  return (
    <section
      aria-label={t("evidence.sectionAria")}
      className="mt-4 grid gap-4 border-t border-[var(--color-border)] pt-4 lg:grid-cols-[minmax(0,2fr)_minmax(16rem,1fr)]"
    >
      <CaptureScreenshot item={item} />
      <CaptureDiagnostics item={item} />
    </section>
  );
}
