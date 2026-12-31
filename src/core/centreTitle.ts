/**
 * Centring a cell's title. Raycast sets titles flush left and has no prop for it,
 * so a title is pushed to the middle with leading spaces HTML doesn't collapse.
 *
 * Which spaces depends on whether the title is searched. Raycast romanises titles
 * before matching, and there U+205F is dropped while every other space stays and
 * costs the title its "matches from the start" score. So search results use
 * U+205F alone, in steps of 3.8 px, leaning left. The layout is replaced as soon as
 * someone types, so there U+200A can fill in the rest, to within a pixel.
 *
 * The numbers are Raycast 2.18.1's: Inter at 13 px with 0.1 px letter spacing, in
 * eight columns. Its zoom setting scales the text and the cell alike. If a later
 * version changes them, titles sit off centre; nothing else breaks.
 */
const SPACE = "\u205f";
const HAIR_SPACE = "\u200a";
const FONT_SIZE = 13;
const LETTER_SPACING = 0.1;
const CELL_WIDTH = (718 - 7 * 8) / 8;

/** Advance widths of Inter from space to `~`, in hundredths of an em. */
const ASCII_WIDTHS = [
  28, 29, 47, 63, 64, 98, 64, 30, 36, 36, 50, 66, 29, 46, 29, 36, 63, 41, 61, 62, 65, 61, 62, 59, 62, 62, 29, 30, 66,
  66, 66, 51, 97, 70, 65, 73, 72, 60, 59, 75, 74, 27, 57, 67, 57, 90, 75, 76, 64, 76, 64, 64, 65, 74, 70, 101, 68, 68,
  63, 36, 31, 36, 47, 46, 32, 56, 61, 57, 61, 58, 33, 61, 59, 24, 24, 55, 24, 88, 59, 60, 61, 61, 39, 53, 30, 59, 56,
  82, 55, 56, 55, 43, 33, 43, 66,
];
const SPACE_WIDTH = 28.1;
const HAIR_SPACE_WIDTH = 9.1;
/** Chinese and Japanese. */
const FULL_WIDTH = 100;
const EMOJI_WIDTH = 123;
const OTHER_WIDTH = 60;

const pixels = (hundredths: number) => (hundredths / 100) * FONT_SIZE + LETTER_SPACING;

function charWidth(char: string): number {
  if (char === SPACE) return pixels(SPACE_WIDTH);
  if (char === HAIR_SPACE) return pixels(HAIR_SPACE_WIDTH);
  const code = char.codePointAt(0)!;
  if (code >= 0x1f000 && code < 0x20000) return pixels(EMOJI_WIDTH);
  return pixels(ASCII_WIDTHS[code - 32] ?? (code >= 0x2e80 ? FULL_WIDTH : OTHER_WIDTH));
}

export function titleWidth(title: string): number {
  return Array.from(title).reduce((sum, char) => sum + charWidth(char), 0);
}

interface Options {
  /** The width taken by something to the right of the title. */
  beside?: number;
  /** Set for search results. */
  searched?: boolean;
}

/** A title too long for the cell stays as it is. */
export function centreTitle(title: string, { beside = 0, searched = false }: Options = {}): string {
  const left = Math.max(0, (CELL_WIDTH - beside - titleWidth(title)) / 2);
  const spaces = Math.floor(left / pixels(SPACE_WIDTH));
  const rest = left - spaces * pixels(SPACE_WIDTH);
  const hairSpaces = searched ? 0 : Math.round(rest / pixels(HAIR_SPACE_WIDTH));
  return SPACE.repeat(spaces) + HAIR_SPACE.repeat(hairSpaces) + title;
}
