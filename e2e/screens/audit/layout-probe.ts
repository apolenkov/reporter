import { pageValue } from "../../setup/environment/page-value.js";

/** The pressed toggle and the clicked one use the same text, including labels with no-break spaces. */
export function pressedIs(label: string): string {
  const expected = pageValue(label.replaceAll(/\s+/gu, " ").trim());
  return String.raw`(() => {
    const label = ${expected};
    return [...document.querySelectorAll('button[aria-pressed]')].some((button) =>
      button.textContent?.replace(/\s+/gu, " ").trim() === label &&
      button.getAttribute('aria-pressed') === 'true');
  })()`;
}
