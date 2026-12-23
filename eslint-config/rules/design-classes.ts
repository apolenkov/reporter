// A class string reaches Tailwind through a JSX attribute whose name ends in
// `className` (`contentClassName` too), a `cn`/`cva` call or a constant such as `CELL_CLASS`. Raw colour values and
// arbitrary px values bypass the tokens and the scales in packages/ui/src/styles/theme.css.
const CLASS_STRING_SCOPES =
  "JSXAttribute[name.name=/[cC]lassName$/] *, CallExpression[callee.name=/^(?:cn|cva)$/] *, VariableDeclarator[id.name=/class(?:es|_?names?)?$/i] *";

const HEX_COLOR = String.raw`#[0-9a-fA-F]{3,8}\b`;
const COLOR_FUNCTION = String.raw`\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(`;
const PALETTE =
  "slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|white|black";
const NAMED_COLOR = String.raw`\[(?:color:)?(?:${PALETTE})\]`;
const TAILWIND_PALETTE_COLOR = String.raw`(?:^|[\s:'"!])(?:bg|text|border(?:-[xytrblse])?|(?:inset-)?ring|outline|fill|stroke|divide|(?:inset-|drop-|text-)?shadow|decoration|accent|caret|from|via|to|placeholder|placeholder:text)-(?:${PALETTE})(?:-\d{2,3})?\b`;
const ARBITRARY_TEXT_PX = String.raw`text-\[[^\]]*px[^\]]*\]`;
// A quoted text or a file name in url() may contain "px" without being a size.
const ARBITRARY_PX = String.raw`(?<!text-)\[(?!url\(|['"])[^\]\s]*\dpx[^\]\s]*\]`;

interface DesignClassRestriction {
  readonly selector: string;
  readonly message: string;
}

function classRestrictions(pattern: string, message: string): DesignClassRestriction[] {
  return [
    {
      selector: `Literal[value=/${pattern}/i]:is(${CLASS_STRING_SCOPES})`,
      message,
    },
    {
      selector: `TemplateElement[value.raw=/${pattern}/i]:is(${CLASS_STRING_SCOPES})`,
      message,
    },
  ];
}

const TOKEN_ADVICE =
  "Use a semantic design token from packages/ui/src/styles/theme.css such as `text-foreground`, `bg-card`, `border-border`, `text-destructive` or the `[var(--color-...)]` form instead of a raw colour.";

const TYPE_SCALE_ADVICE =
  "Use the type scale instead: `text-xs` (12px), `text-compact` (13px), `text-sm` (14px), `text-base` (16px), `text-lg` (18px), `text-xl` (20px) or `text-2xl` (24px).";

const SPACING_SCALE_ADVICE =
  "Use the spacing scale (`h-4.5` is 18px), a token, or rem inside the brackets, so the size follows the reader's text size.";

/** The same shapes for strings outside the class scopes, see raw-design-values.ts. */
export const RAW_VALUE_PATTERNS: readonly (readonly [pattern: string, message: string])[] = [
  [HEX_COLOR, `Raw hex colour is forbidden. ${TOKEN_ADVICE}`],
  [COLOR_FUNCTION, `Raw colour function is forbidden. ${TOKEN_ADVICE}`],
  [NAMED_COLOR, `Named colour is forbidden. ${TOKEN_ADVICE}`],
  [TAILWIND_PALETTE_COLOR, `Palette colour is forbidden. ${TOKEN_ADVICE}`],
  [ARBITRARY_TEXT_PX, `Arbitrary px text size is forbidden. ${TYPE_SCALE_ADVICE}`],
  [ARBITRARY_PX, `Arbitrary px value is forbidden. ${SPACING_SCALE_ADVICE}`],
];

export const DESIGN_CLASS_RESTRICTIONS: readonly DesignClassRestriction[] = [
  ...classRestrictions(HEX_COLOR, `Raw hex colour is forbidden in classes. ${TOKEN_ADVICE}`),
  ...classRestrictions(
    COLOR_FUNCTION,
    `Raw rgb() or other colour function is forbidden in classes. ${TOKEN_ADVICE}`,
  ),
  ...classRestrictions(NAMED_COLOR, `Named colour is forbidden in classes. ${TOKEN_ADVICE}`),
  ...classRestrictions(
    TAILWIND_PALETTE_COLOR,
    `Tailwind palette colour is forbidden in classes. ${TOKEN_ADVICE}`,
  ),
  ...classRestrictions(
    ARBITRARY_TEXT_PX,
    `Arbitrary px text size is forbidden in classes. ${TYPE_SCALE_ADVICE}`,
  ),
  ...classRestrictions(
    ARBITRARY_PX,
    `Arbitrary px value is forbidden in classes. ${SPACING_SCALE_ADVICE}`,
  ),
];
