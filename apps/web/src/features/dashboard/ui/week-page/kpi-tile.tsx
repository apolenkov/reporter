import Link from "next/link";
import type { JSX, ReactNode } from "react";

type KpiTone = "plain" | "blocked" | "risk" | "return" | "calm";

const TONE_CLASS: Readonly<Record<KpiTone, string>> = {
  plain: "text-[var(--color-foreground)]",
  blocked: "text-[var(--color-destructive-emphasis)]",
  risk: "text-[var(--color-status-at-risk-fg)]",
  return: "text-[var(--color-status-in-progress-fg)]",
  calm: "text-[var(--color-muted-foreground)]",
};

export const KPI_GRID_CLASS =
  "grid grid-cols-[repeat(auto-fit,minmax(8.5rem,1fr))] gap-2 md:gap-3 lg:grid-cols-4";
export const KPI_CARD_CLASS =
  "rounded-[var(--radius)] border border-[var(--color-border-subtle)] bg-[var(--color-card)]";

const BODY_CLASS = "flex h-full min-w-0 flex-col justify-start px-3 py-3 md:px-4";
const LINK_CLASS = `${BODY_CLASS} rounded-[var(--radius)] hover:bg-[var(--color-surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]`;

export interface KpiTileProps {
  readonly value: string | number;
  readonly word?: string | undefined;
  readonly note: string;
  readonly tone: KpiTone;
  readonly icon?: ReactNode;
}

export function KpiTileBody({ value, word, note, tone, icon }: KpiTileProps): JSX.Element {
  return (
    <>
      <span className={`flex flex-wrap items-center gap-x-2 ${TONE_CLASS[tone]}`}>
        {icon}
        <span className="text-2xl font-semibold">{value}</span>
        {word ? (
          <>
            {" "}
            <span className="text-compact font-semibold">{word}</span>
          </>
        ) : null}
      </span>
      <span className="text-compact text-[var(--color-muted-foreground)]">{note}</span>
    </>
  );
}

interface KpiTileLinkProps extends KpiTileProps {
  readonly href?: string | undefined;
  readonly expanded?: boolean | undefined;
  readonly onActivate?: (() => void) | undefined;
}

function TileContent({ href, expanded, onActivate, ...body }: KpiTileLinkProps): JSX.Element {
  if (!href) {
    return (
      <div className={BODY_CLASS}>
        <KpiTileBody {...body} />
      </div>
    );
  }
  // A place on this page: the browser scrolls there and moves the focus itself.
  if (href.startsWith("#")) {
    return (
      <a href={href} className={LINK_CLASS}>
        <KpiTileBody {...body} />
      </a>
    );
  }
  return (
    <Link
      href={href}
      scroll={false}
      aria-expanded={expanded}
      {...(onActivate ? { onClick: onActivate } : {})}
      className={LINK_CLASS}
    >
      <KpiTileBody {...body} />
    </Link>
  );
}

/** A figure that leads to its list; without an address it is calm text. */
export function KpiTile(props: KpiTileLinkProps): JSX.Element {
  return (
    <div className={KPI_CARD_CLASS}>
      <TileContent {...props} />
    </div>
  );
}
