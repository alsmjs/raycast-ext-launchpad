import { environment } from "@raycast/api";
import { existsSync, mkdirSync, readdirSync, rmSync, statSync } from "fs";
import { join } from "path";
import { Card, cardKey } from "../core/cards";
import { DEFAULT_ICON_APPEARANCE, parseIconAppearance } from "../core/iconAppearance";
import { BIN, run, runAsync } from "./proc";

/**
 * The pictures the grid shows, drawn by `assets/drawCards.js` and cached on disk.
 *
 * Looking them up costs a few `stat`s per app and no subprocess. Drawing takes
 * about 0.1 s for a card or two, and 2 s for every app from cold.
 */
export interface CardImage {
  light: string;
  dark: string;
}

const BUILD_TIMEOUT_MS = 30_000;

const cacheDir = () => join(environment.supportPath, "cards");

/**
 * The appearance the icons on screen were drawn for. It moves only once a new set
 * is ready, so until then everything keeps finding the old one.
 */
let shownAppearance = DEFAULT_ICON_APPEARANCE;

export function getIconAppearance(): string {
  return shownAppearance;
}

export function setIconAppearance(appearance: string): void {
  shownAppearance = appearance;
}

/** What System Settings asks for right now. */
export async function systemIconAppearance(): Promise<string> {
  const raw = await runAsync(BIN.defaults, ["read", "-g"]);
  return raw ? parseIconAppearance(raw) : shownAppearance;
}

/** Changes with every app update. 0 when the app is gone from disk. */
function iconStamp(appPath: string): number {
  try {
    return statSync(join(appPath, "Contents/Info.plist")).mtimeMs;
  } catch {
    return 0;
  }
}

function imageOf(card: Card, appearance = shownAppearance): CardImage {
  const file = join(cacheDir(), cardKey(card, card.icons.map(iconStamp), appearance));
  return { light: `${file}-light.png`, dark: `${file}-dark.png` };
}

const isDrawn = ({ light, dark }: CardImage) => existsSync(light) && existsSync(dark);

/** Card id → image, for every card that has one. */
export function lookupCards(cards: Card[]): Record<string, CardImage> {
  const images: Record<string, CardImage> = {};
  for (const card of cards) {
    const image = imageOf(card);
    if (isDrawn(image)) images[card.id] = image;
  }
  return images;
}

function missingCards(cards: Card[], appearance?: string): (Card & CardImage)[] {
  mkdirSync(cacheDir(), { recursive: true });
  return cards.map((card) => ({ ...card, ...imageOf(card, appearance) })).filter((card) => !isDrawn(card));
}

const drawArgs = (missing: (Card & CardImage)[]) => [
  "-l",
  "JavaScript",
  join(environment.assetsPath, "drawCards.js"),
  process.arch,
  JSON.stringify(missing),
];

/** Draw every card that isn't cached yet. Returns how many now are. */
export async function buildCards(cards: Card[], appearance: string): Promise<number> {
  const missing = missingCards(cards, appearance);
  if (missing.length === 0) return 0;
  await runAsync(BIN.osascript, drawArgs(missing), BUILD_TIMEOUT_MS);
  return missing.filter(isDrawn).length;
}

/** The blocking version, for a card that has to be right in this frame. */
export function buildCardsSync(cards: Card[]): void {
  const missing = missingCards(cards);
  if (missing.length > 0) run(BIN.osascript, drawArgs(missing));
}

/** Remove images no current card uses, and the caches of versions before cards. */
export function pruneCards(cards: Card[]): void {
  const wanted = new Set(cards.flatMap((card) => Object.values(imageOf(card))));
  try {
    for (const file of readdirSync(cacheDir())) {
      const path = join(cacheDir(), file);
      if (!wanted.has(path)) rmSync(path, { force: true });
    }
    for (const old of ["app-icons", "folder-icons"]) {
      rmSync(join(environment.supportPath, old), { recursive: true, force: true });
    }
  } catch {
    /* best-effort */
  }
}
