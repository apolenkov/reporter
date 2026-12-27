"use client";

import { type ComponentProps, type ComponentType, type JSX, useEffect, useState } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { PageState } from "../../../../shared/ui/feedback/page-state/page-state";
import type { HeadSlidesClient as HeadDeck } from "../head-slides-client";
import type { LeadSlidesClient as LeadDeck } from "../lead-slides-client";
import { SlideSkeleton } from "../slide-layout/slide-skeleton";

type HeadDeckProps = NonNullable<ComponentProps<typeof HeadDeck>>;
type LeadDeckProps = ComponentProps<typeof LeadDeck>;

interface DeckSource<Props> {
  /** The deck once it is fetched, so that a later opening shows it at once. */
  readonly loaded: () => ComponentType<Props> | null;
  readonly load: () => Promise<ComponentType<Props>>;
}

function createDeckSource<Props>(
  fetchDeck: () => Promise<ComponentType<Props>>,
): DeckSource<Props> {
  const state: { deck?: ComponentType<Props>; promise?: Promise<ComponentType<Props>> } = {};
  return {
    loaded: () => state.deck ?? null,
    load: () => {
      state.promise ??= fetchDeck().then(
        (deck) => {
          state.deck = deck;
          return deck;
        },
        (error: unknown) => {
          delete state.promise;
          throw error;
        },
      );
      return state.promise;
    },
  };
}

const DECKS = {
  head: createDeckSource<HeadDeckProps>(() =>
    import("../head-slides-client").then((module) => module.HeadSlidesClient),
  ),
  lead: createDeckSource<LeadDeckProps>(() =>
    import("../lead-slides-client").then((module) => module.LeadSlidesClient),
  ),
} as const;

/** Fetches the deck after the report is on screen, so that the switch to Slides does not wait. */
export function useSlidesPreload(audience: keyof typeof DECKS, ready: boolean): void {
  useEffect(() => {
    if (!ready) return;
    // A failed early fetch is not an error yet: opening Slides tries again.
    DECKS[audience].load().catch(() => undefined);
  }, [audience, ready]);
}

interface DeckLoad<Props> {
  readonly deck: ComponentType<Props> | null;
  readonly failed: boolean;
  readonly retry: () => void;
}

/**
 * `React.lazy` would remember a failed fetch and replace the page with an error
 * screen; here the page stays and the reader can ask for the deck again.
 */
function useDeck<Props>(source: DeckSource<Props>): DeckLoad<Props> {
  const [deck, setDeck] = useState(source.loaded);
  const [failed, setFailed] = useState(false);
  const loading = deck === null && !failed;
  useEffect(() => {
    if (!loading) return;
    const mounted = new AbortController();
    source.load().then(
      (fetched) => {
        if (!mounted.signal.aborted) setDeck(() => fetched);
      },
      () => {
        if (!mounted.signal.aborted) setFailed(true);
      },
    );
    return () => {
      mounted.abort();
    };
  }, [loading, source]);
  return {
    deck,
    failed,
    retry: () => {
      setFailed(false);
    },
  };
}

interface DeckNotLoadedProps {
  readonly title: string;
  readonly description: string;
  readonly onRetry: () => void;
}

function DeckNotLoaded({ title, description, onRetry }: DeckNotLoadedProps): JSX.Element {
  const t = useTranslations("siteSlides");
  return (
    <PageState
      title={title}
      titleAs="h2"
      description={description}
      retry={{ label: t("empty.retry"), retrying: false, onRetry }}
    />
  );
}

export function HeadSlidesClient(props: HeadDeckProps): JSX.Element {
  const t = useTranslations("siteSlides");
  const { deck: Deck, failed, retry } = useDeck(DECKS.head);
  if (Deck !== null) return <Deck {...props} />;
  if (failed) {
    return (
      <DeckNotLoaded
        title={t("empty.loadErrorTitle")}
        description={t("empty.headLoadErrorMessage")}
        onRetry={retry}
      />
    );
  }
  const hostOwnsFullscreen = props.isFullscreen !== undefined && props.onToggle !== undefined;
  return <SlideSkeleton toolbar={hostOwnsFullscreen ? "none" : "fullscreen"} />;
}

export function LeadSlidesClient(props: LeadDeckProps): JSX.Element {
  const t = useTranslations("siteSlides");
  const { deck: Deck, failed, retry } = useDeck(DECKS.lead);
  if (Deck !== null) return <Deck {...props} />;
  if (failed) {
    return (
      <DeckNotLoaded
        title={t("empty.leadLoadErrorTitle")}
        description={t("empty.leadLoadErrorMessage")}
        onRetry={retry}
      />
    );
  }
  return <SlideSkeleton toolbar={props.onToggle === undefined ? "fullscreen" : "none"} />;
}
