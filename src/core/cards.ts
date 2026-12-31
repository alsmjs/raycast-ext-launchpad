import crypto from "crypto";
import { isOverrideActive, LaunchpadConfig } from "./types";

/**
 * What every cell shows, as one picture: icon and name drawn together. Raycast
 * can neither centre a title nor wrap it, so the grid has no titles.
 */
export interface Card {
  /** Bundle id, folder id, or `HIDDEN_CARD_ID`. */
  id: string;
  kind: "app" | "folder" | "hidden";
  title: string;
  /** A second, dimmer line. */
  detail?: string;
  /** Paths of the apps whose icons are drawn. */
  icons: string[];
}

export const HIDDEN_CARD_ID = "hidden";
/** A folder shows a 3×3 grid of icons. */
const FOLDER_ICONS = 9;

/** Bump after changing how cards are drawn. */
const CARD_VERSION = "v1";

const countApps = (count: number) => (count === 1 ? "1 app" : `${count} apps`);

export function cardsFor(config: LaunchpadConfig): Card[] {
  const apps = [...config.uncategorized, ...config.folders.flatMap((f) => f.apps), ...config.hidden];
  const cards: Card[] = [
    ...config.folders.map((f) => ({
      id: f.id,
      kind: "folder" as const,
      title: f.name,
      detail: countApps(f.apps.length),
      icons: f.apps.slice(0, FOLDER_ICONS).map((a) => a.path),
    })),
    ...apps.map((a) => ({
      id: a.bundleId,
      kind: "app" as const,
      // The globe marks an app that launches with an injected environment.
      title: isOverrideActive(config.launchOverrides[a.bundleId]) ? `🌐 ${a.name}` : a.name,
      icons: [a.path],
    })),
  ];
  if (config.hidden.length > 0) {
    cards.push({
      id: HIDDEN_CARD_ID,
      kind: "hidden",
      title: `${config.hidden.length} hidden ${config.hidden.length === 1 ? "app" : "apps"}`,
      icons: [],
    });
  }
  return cards;
}

/** The cards in `after` that look different from, or weren't in, `before`. */
export function changedCards(before: Card[], after: Card[]): Card[] {
  const seen = new Set(before.map((card) => JSON.stringify(card)));
  return after.filter((card) => !seen.has(JSON.stringify(card)));
}

/**
 * Names a card's image. `iconStamps` are the modification times of the apps'
 * `Info.plist`, so an app update redraws its card and its folder's. `appearance`
 * is the system's icon appearance. A new name rather than an overwritten file,
 * because Raycast loads an image once per path.
 */
export function cardKey(card: Card, iconStamps: number[], appearance: string): string {
  const { kind, title, detail, icons } = card;
  return crypto
    .createHash("md5")
    .update(JSON.stringify([CARD_VERSION, appearance, kind, title, detail, icons, iconStamps]))
    .digest("hex");
}
