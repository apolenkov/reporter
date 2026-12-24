"use client";

import { UiTextProvider } from "@weeklyreport/ui/lib/ui-text";
import { createTranslator, type Messages, type NamespaceKeys, type NestedKeyOf } from "next-intl";
import {
  createContext,
  type JSX,
  type ReactNode,
  type RefObject,
  use,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  type AppLocale,
  LOCALE_COOKIE,
  LOCALE_COOKIE_MAX_AGE_SECONDS,
  resolveLocale,
} from "./config";
import {
  forgetFailedLoad,
  loadedDictionary,
  loadMessages,
  messagesIfLoaded,
} from "./dictionaries/registry";
import { useRouteTitleLanguage } from "./dictionaries/route-title";

interface I18nContextValue {
  readonly locale: AppLocale;
  readonly messages: Messages;
  readonly setLocale: (locale: AppLocale) => void;
  /** While held, a language change waits for the administration texts too; returns the release. */
  readonly holdAdminTexts: () => () => void;
}

const I18nContext = createContext<I18nContextValue | null>(null);

// Unit tests render leaves without the root provider; they keep running on the
// English dictionary, while explicit locale tests mount I18nProvider.
const TEST_FALLBACK: I18nContextValue | null =
  process.env.NODE_ENV === "test"
    ? {
        locale: "en",
        get messages() {
          return loadedDictionary("en").messages;
        },
        setLocale: () => undefined,
        holdAdminTexts: () => () => undefined,
      }
    : null;

function useI18nContext(): I18nContextValue {
  const context = useContext(I18nContext);
  if (context !== null) return context;
  if (TEST_FALLBACK !== null) return TEST_FALLBACK;
  throw new Error("I18nProvider is required");
}

function writeLocaleCookie(locale: AppLocale): void {
  const parts = [
    `${LOCALE_COOKIE}=${locale}`,
    "path=/",
    `max-age=${LOCALE_COOKIE_MAX_AGE_SECONDS}`,
    "samesite=lax",
  ];
  // `document.cookie` is the browser persistence seam; the value was resolved
  // to one of the two supported locales before it reaches this function.
  (document as { cookie: string }).cookie = parts.join("; ");
}

interface LocaleRequest {
  readonly resolved: AppLocale;
  readonly requested: RefObject<AppLocale>;
  readonly adminHolds: RefObject<number>;
  readonly commit: (next: AppLocale) => void;
}

// Asked again after each load: the reader may have entered /admin meanwhile.
function applyWhenLoaded({ resolved, requested, adminHolds, commit }: LocaleRequest): void {
  const apply = (): void => {
    if (requested.current !== resolved) return;
    const part = adminHolds.current > 0 ? "admin" : "common";
    if (messagesIfLoaded(resolved, part) !== undefined) {
      writeLocaleCookie(resolved);
      commit(resolved);
      return;
    }
    void loadMessages(resolved, part).then(apply, (error: unknown) => {
      // The page keeps its language; choosing again retries.
      forgetFailedLoad();
      reportError(error);
    });
  };
  apply();
}

// The last choice wins when an earlier dictionary arrives late.
function useLocaleChoice(locale: AppLocale, commit: (next: AppLocale) => void) {
  const requested = useRef(locale);
  const adminHolds = useRef(0);
  const holdAdminTexts = useCallback(() => {
    adminHolds.current += 1;
    return () => {
      adminHolds.current -= 1;
    };
  }, []);
  const setLocale = useCallback(
    (next: AppLocale) => {
      const resolved = resolveLocale(next);
      requested.current = resolved;
      applyWhenLoaded({ resolved, requested, adminHolds, commit });
    },
    [commit],
  );
  return { setLocale, holdAdminTexts };
}

function useUiText(messages: Messages) {
  const { actions, optionalField } = messages.common;
  return useMemo(
    () => ({ close: actions.close, optional: optionalField, retry: actions.retry }),
    [actions, optionalField],
  );
}

interface I18nProviderProps {
  readonly initialLocale: AppLocale;
  readonly children: ReactNode;
}

export function I18nProvider({ initialLocale, children }: I18nProviderProps): JSX.Element {
  const [locale, setLocaleState] = useState<AppLocale>(() => resolveLocale(initialLocale));

  // Suspends only until the dictionary chunk arrives; during hydration the server HTML stays on screen.
  const messages = use(loadMessages(locale));

  useRouteTitleLanguage(locale, messages);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const { setLocale, holdAdminTexts } = useLocaleChoice(locale, setLocaleState);
  const value = useMemo<I18nContextValue>(
    () => ({ locale, messages, setLocale, holdAdminTexts }),
    [locale, messages, setLocale, holdAdminTexts],
  );
  const uiText = useUiText(messages);

  return (
    <I18nContext.Provider value={value}>
      <UiTextProvider text={uiText}>{children}</UiTextProvider>
    </I18nContext.Provider>
  );
}

/** Adds the administration texts for the screens under it; they wait for them as the app waits for the rest. */
export function AdminTextsProvider({ children }: { readonly children: ReactNode }): JSX.Element {
  const context = useI18nContext();
  const { locale, holdAdminTexts } = context;
  const messages = use(loadMessages(locale, "admin"));
  useLayoutEffect(() => holdAdminTexts(), [holdAdminTexts]);
  const value = useMemo(() => ({ ...context, messages }), [context, messages]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useAppLocale(): AppLocale {
  return useI18nContext().locale;
}

export function useSetAppLocale(): (locale: AppLocale) => void {
  return useI18nContext().setLocale;
}

type AppNamespace = NamespaceKeys<Messages, NestedKeyOf<Messages>>;

export type AppTranslator<Namespace extends AppNamespace> = ReturnType<
  typeof createTranslator<Messages, Namespace>
>;

export function useTranslations<Namespace extends AppNamespace = never>(
  namespace?: Namespace,
): AppTranslator<Namespace> {
  const { locale, messages } = useI18nContext();
  return useMemo(
    () =>
      createTranslator<Messages, Namespace>({
        locale,
        messages,
        ...(namespace === undefined ? {} : { namespace }),
      }),
    [locale, messages, namespace],
  );
}
