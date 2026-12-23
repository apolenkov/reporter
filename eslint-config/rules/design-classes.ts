// A class string reaches Tailwind through a JSX attribute whose name ends in
// `className` (`contentClassName` too) or a `cn`/`cva` call. Raw colour values and arbitrary px text sizes bypass the
// design tokens and the type scale in packages/ui/src/styles/theme.css.
const CLASS_STRING_SCOPES =
  "JSXAttribute[name.name=/[cC]lassName$/] *, CallExpression[callee.name=/^(?:cn|cva)$/] *";

const HEX_COLOR = String.raw`#[0-9a-fA-F]{3,8}\b`;
const RGB_COLOR = String.raw`rgba?\(`;
const TAILWIND_PALETTE_COLOR = String.raw`(?:^|[\s:'"!])(?:bg|text|border(?:-[xytrblse])?|ring|outline|fill|stroke|divide|shadow|decoration|accent|caret|from|via|to|placeholder|placeholder:text)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|white|black)(?:-\d{2,3})?\b`;
const ARBITRARY_TEXT_PX = String.raw`text-\[[^\]]*px[^\]]*\]`;

interface DesignClassRestriction {
  readonly selector: string;
  readonly message: string;
}

function classRestrictions(pattern: string, message: string): DesignClassRestriction[] {
  return [
    {
      selector: `Literal[value=/${pattern}/]:is(${CLASS_STRING_SCOPES})`,
      message,
    },
    {
      selector: `TemplateElement[value.raw=/${pattern}/]:is(${CLASS_STRING_SCOPES})`,
      message,
    },
  ];
}

const TOKEN_ADVICE =
  "Use a semantic design token from packages/ui/src/styles/theme.css such as `text-foreground`, `bg-card`, `border-border`, `text-destructive` or the `[var(--color-...)]` form instead of a raw colour.";

const TYPE_SCALE_ADVICE =
  "Use the type scale instead: `text-xs` (12px), `text-compact` (13px), `text-sm` (14px), `text-base` (16px), `text-lg` (18px), `text-xl` (20px) or `text-2xl` (24px).";

export const DESIGN_CLASS_RESTRICTIONS: readonly DesignClassRestriction[] = [
  ...classRestrictions(HEX_COLOR, `Raw hex colour is forbidden in classes. ${TOKEN_ADVICE}`),
  ...classRestrictions(RGB_COLOR, `Raw rgb() colour is forbidden in classes. ${TOKEN_ADVICE}`),
  ...classRestrictions(
    TAILWIND_PALETTE_COLOR,
    `Tailwind palette colour is forbidden in classes. ${TOKEN_ADVICE}`,
  ),
  ...classRestrictions(
    ARBITRARY_TEXT_PX,
    `Arbitrary px text size is forbidden in classes. ${TYPE_SCALE_ADVICE}`,
  ),
];
