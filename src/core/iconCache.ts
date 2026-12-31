import crypto from "crypto";

/** A folder icon is a 3×3 composite, so only the first nine apps matter. */
export const MAX_ICON_CELLS = 9;

/**
 * Bump to invalidate every cached composite at once, e.g. after changing the
 * layout constants or the cache location.
 */
export const ICON_CACHE_VERSION = "v5-app-icons";

/** The apps that actually appear in a folder's composite icon. */
export function iconSourcePaths(appPaths: string[]): string[] {
  return appPaths.slice(0, MAX_ICON_CELLS);
}

/**
 * Cache key for a folder's composite icon.
 *
 * `iconKeys` are the `appIconKey`s of the apps drawn in it, so an app update
 * that changes an icon also invalidates every folder showing it.
 *
 * Deliberately position-sensitive: the keys are joined in order, so reordering
 * the top nine apps produces a different key and the icon is rebuilt. That is
 * the point — the composite shows those apps in that arrangement.
 */
export function folderIconKey(folderId: string, iconKeys: string[]): string {
  return crypto
    .createHash("md5")
    .update(`${ICON_CACHE_VERSION}:${folderId}${iconKeys.slice(0, MAX_ICON_CELLS).join("|")}`)
    .digest("hex");
}

// ── App icons ──────────────────────────────────────────────────────────────

/**
 * Pixel width of a cached app icon.
 *
 * Raycast 2 renders `{ fileIcon }` at a resolution too low for a grid cell, so
 * app icons are drawn and cached by us instead. 256 is above 1:1 for a grid
 * cell on a Retina display; 512 costs ~4× the decoded
 * memory on Raycast's side (100 apps × 512² × RGBA ≈ 100 MB vs ≈ 26 MB). If 256
 * ever reads soft, raise it — the size is part of the cache key.
 */
export const APP_ICON_SIZE = 256;

/** Bump to invalidate every cached app icon, e.g. after changing the size. */
export const APP_ICON_CACHE_VERSION = "v2-system";

/**
 * Cache key for one app's icon.
 *
 * Bundle path plus `Info.plist`'s mtime: a single `stat`, cheap enough to check
 * for every app on every launch, and an app update rewrites `Info.plist`.
 *
 * `appearance` is in the key, rather than the file being overwritten, because
 * Raycast loads an image once per path and wouldn't show new contents.
 */
export function appIconKey(appPath: string, infoPlistMtimeMs: number, appearance: string): string {
  return crypto
    .createHash("md5")
    .update(`${APP_ICON_CACHE_VERSION}:${APP_ICON_SIZE}:${appearance}:${appPath}:${infoPlistMtimeMs}`)
    .digest("hex");
}

export const DEFAULT_ICON_APPEARANCE = "RegularLight";

/**
 * The icon appearance chosen in System Settings, from the output of
 * `defaults read -g`: Regular, Clear or Tinted, each Light, Dark or Automatic,
 * and unset for the default. Automatic is resolved to what it means right now.
 */
export function parseIconAppearance(globalDefaults: string): string {
  const read = (key: string) => globalDefaults.match(new RegExp(`^\\s*${key} = "?(.*?)"?;$`, "m"))?.[1];

  const interfaceStyle = read("AppleInterfaceStyle") === "Dark" ? "Dark" : "Light";
  const theme = (read("AppleIconAppearanceTheme") ?? DEFAULT_ICON_APPEARANCE).replace("Automatic", interfaceStyle);
  if (!theme.startsWith("Tinted")) return theme;

  return [theme, read("AppleIconAppearanceTintColor"), read("AppleIconAppearanceCustomTintColor")].join(" ");
}
