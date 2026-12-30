const SCENE_WIDTH = 1440;
const SIDE_BY_SIDE_REM = 64;

// Sizes of the slide scene: one unit is 1/1440 of the slide width.
export const SCENE = {
  contentWidth: 1384,
  textSize: 18,
  lineHeight: 23.4,
  // Room under a one-line header; every further title line takes its own height.
  room: 666,
  titleLineHeight: 41,
  titleFontSize: 34,
  // What the status pill, the slide number and the counts leave to the title.
  titleWidth: 620,
  headingHeight: 34,
  // At the 64rem container breakpoint, one rem occupies 1440 / 64 scene units.
  listGap: SCENE_WIDTH / SIDE_BY_SIDE_REM,
} as const;

// Advance widths in em, measured against the line breaks of the approved slides.
// The first group that holds the character gives its width.
const GLYPHS = {
  space: { pattern: /[ \u00A0]/u, width: 0.26 },
  narrow: { pattern: /[ilI.,:;'|!·]/u, width: 0.28 },
  slim: { pattern: /[fjrt()[\]\-/"]/u, width: 0.38 },
  widest: { pattern: /[ШЩЖМЮФЫWM@—]/u, width: 0.92 },
  wide: { pattern: /[шщжмюфыwm]/u, width: 0.8 },
  short: { pattern: /[гтсзкуэcsxzkvy]/u, width: 0.51 },
  capital: { pattern: /\p{Lu}/u, width: 0.7 },
  digit: { pattern: /\p{Nd}/u, width: 0.6 },
  other: { pattern: /./u, width: 0.575 },
} as const;

function charWidth(char: string): number {
  const glyph = Object.values(GLYPHS).find(({ pattern }) => pattern.test(char));
  return (glyph ?? GLYPHS.other).width;
}

interface Line {
  readonly count: number;
  readonly used: number;
}

// A word wider than the whole line is broken between characters.
function breakWord(word: string, room: number, { count }: Line): Line {
  return Array.from(word).reduce<Line>(
    (line, char) => {
      const width = charWidth(char);
      return line.used + width > room
        ? { count: line.count + 1, used: width }
        : { count: line.count, used: line.used + width };
    },
    { count, used: 0 },
  );
}

function paragraphLines(paragraph: string, room: number): number {
  const words = paragraph.split(/[ \t]+/u).filter((word) => word !== "");
  return words.reduce<Line>(
    (line, word) => {
      const width = Array.from(word).reduce((sum, char) => sum + charWidth(char), 0);
      const joined = line.used === 0 ? width : line.used + charWidth(" ") + width;
      if (joined <= room) return { count: line.count, used: joined };
      const fresh = line.used === 0 ? line : { count: line.count + 1, used: 0 };
      return width <= room ? { ...fresh, used: width } : breakWord(word, room, fresh);
    },
    { count: 1, used: 0 },
  ).count;
}

/** How many lines the text takes at this width, wrapped greedily by words. */
export function textLines(text: string, width: number, textSize: number = SCENE.textSize): number {
  const room = width / textSize;
  return text.split("\n").reduce((sum, paragraph) => sum + paragraphLines(paragraph, room), 0);
}
