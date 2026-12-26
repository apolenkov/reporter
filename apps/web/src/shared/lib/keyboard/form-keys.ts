"use client";

import { createContext, type KeyboardEvent, useContext } from "react";

export type FormKeyHandler = (event: KeyboardEvent) => void;

// A form's own shortcuts (Escape, save) are heard by every control that takes
// focus inside it: each control asks for the handler and listens itself, so the
// form element stays free of key listeners.
export const FormKeysContext = createContext<FormKeyHandler | undefined>(undefined);

export function useFormKeys(): FormKeyHandler | undefined {
  return useContext(FormKeysContext);
}
