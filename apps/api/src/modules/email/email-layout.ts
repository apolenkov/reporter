import type { EmailLocale } from "./email-copy";

// Product palette: --color-brand-green from docs/design/color.md.
export const BRAND_GREEN = "#006241";

const HTML_ESCAPES: Readonly<Record<string, string>> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

// Every interpolated value — names, periods, URLs, titles — passes through
// here: the recipient's mail client renders this HTML.
export const escapeHtml = (value: string): string =>
  value.replaceAll(/[&<>"']/g, (char) => HTML_ESCAPES[char] ?? char);

// Only web links may reach an href; anything else is a caller bug, not
// something to silently rewrite.
export const safeHref = (url: string): string => {
  const { protocol } = new URL(url);
  if (protocol !== "http:" && protocol !== "https:") {
    throw new Error(`Email link must be http(s), got ${protocol}`);
  }
  return escapeHtml(url);
};

const DARK_THEME_STYLES = [
  "@media (prefers-color-scheme: dark) {",
  ".email-body { background-color: #0d1b16 !important; }",
  ".email-card { background-color: #14231d !important; }",
  ".email-heading { color: #f2f0eb !important; }",
  ".email-text { color: #dbe4df !important; }",
  ".email-list { color: #dbe4df !important; }",
  ".email-muted { color: #b6c3bc !important; }",
  ".email-link { color: #8fd3b6 !important; }",
  `.email-button { background-color: ${BRAND_GREEN} !important; color: #ffffff !important; }`,
  "}",
].join(" ");

// Responsive, mail-client-safe shell: a fluid card with modest side padding,
// an explicit viewport and a dark-theme override for mail apps that honor it.
export function emailDocument({
  locale,
  title,
  body,
}: {
  readonly locale: EmailLocale;
  readonly title: string;
  readonly body: string;
}): string {
  return [
    `<!DOCTYPE html><html lang="${locale}"><head><meta charset="UTF-8">`,
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<meta name="color-scheme" content="light dark">',
    '<meta name="supported-color-schemes" content="light dark">',
    `<title>${escapeHtml(title)}</title>`,
    `<style>${DARK_THEME_STYLES}</style></head>`,
    `<body class="email-body" style="margin:0;padding:0;background-color:#eef1ec;font-family:ui-sans-serif,system-ui,-apple-system,'Segoe UI',sans-serif">`,
    `<div style="display:none;overflow:hidden;line-height:1px;opacity:0;max-height:0;max-width:0">${escapeHtml(title)}</div>`,
    '<div class="email-body" style="width:100%;padding:16px 12px;box-sizing:border-box;background-color:#eef1ec">',
    `<div class="email-card" style="width:100%;max-width:36rem;margin:0 auto;box-sizing:border-box;background-color:#fffefb;padding:24px;border-radius:8px">${body}</div>`,
    "</div></body></html>",
  ].join("");
}

export function emailHeading(text: string): string {
  return `<h1 class="email-heading" style="margin:0 0 16px;font-size:20px;line-height:1.3;color:#101828;overflow-wrap:anywhere">${escapeHtml(text)}</h1>`;
}

export function emailText(text: string): string {
  return `<p class="email-text" style="margin:0 0 12px;font-size:16px;line-height:1.5;color:#364153;overflow-wrap:anywhere">${escapeHtml(text)}</p>`;
}

export function emailMultilineText(text: string): string {
  return `<p class="email-text" style="margin:0 0 12px;font-size:16px;line-height:1.5;color:#364153;overflow-wrap:anywhere;white-space:pre-wrap">${escapeHtml(text)}</p>`;
}

export function emailButton(href: string, label: string): string {
  return [
    '<p style="margin:20px 0 0">',
    `<a class="email-button" href="${safeHref(href)}" style="display:inline-block;max-width:100%;box-sizing:border-box;background-color:${BRAND_GREEN};color:#ffffff;padding:12px 20px;border-radius:6px;text-decoration:none;font-weight:600;font-size:16px;line-height:1.4;overflow-wrap:anywhere">`,
    `${escapeHtml(label)}</a></p>`,
  ].join("");
}
