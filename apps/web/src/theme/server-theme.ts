import { cookies } from "next/headers";

import { type AppTheme, resolveTheme, THEME_COOKIE, themeAttribute } from "./config";

export interface RequestTheme {
  readonly choice: AppTheme;
  readonly attribute: "light" | "dark" | null;
}

// The root layout resolves the cookie on the server so the first paint already
// has the right color scheme and no inline script is needed.
export async function readRequestTheme(): Promise<RequestTheme> {
  const cookieStore = await cookies();
  const choice = resolveTheme(cookieStore.get(THEME_COOKIE)?.value);
  return { choice, attribute: themeAttribute(choice) };
}
