"use client";

import * as React from "react";

interface UiText {
  readonly close: string;
  readonly optional: string;
  readonly retry: string;
}

const UiTextContext = React.createContext<UiText>({
  close: "Close",
  optional: "optional",
  retry: "Retry",
});

/** Gives shared components their few built-in words in the interface language. */
export function UiTextProvider({
  text,
  children,
}: Readonly<{ text: UiText; children: React.ReactNode }>): React.JSX.Element {
  return <UiTextContext value={text}>{children}</UiTextContext>;
}

/** Reads the built-in words of shared components. */
export function useUiText(): UiText {
  return React.use(UiTextContext);
}
