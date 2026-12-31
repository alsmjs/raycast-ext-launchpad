import { environment } from "@raycast/api";
import { existsSync, mkdirSync, readdirSync, statSync, unlinkSync } from "fs";
import { join } from "path";
import { APP_ICON_SIZE, appIconKey, DEFAULT_ICON_APPEARANCE, parseIconAppearance } from "../core/iconCache";
import { BIN, run, runAsync } from "./proc";

/**
 * Per-app icons, asked from macOS and cached on disk.
 *
 * macOS is asked rather than the bundle: the `.icns` inside can be an empty shell
 * (Books) or an older design than the Dock shows (Phone, Clock, Dictionary).
 * Raycast's `{ fileIcon }` asks macOS too, but at 44 px, which is blurry in a grid.
 *
 * Cost model:
 *   - lookup: one `stat` of Info.plist + one `existsSync` per app, no
 *     subprocess. Done once at startup and after a sync, never per render and
 *     never on a user mutation — moving an app doesn't change its icon.
 *   - build: only on a cache miss, one `osascript` for the whole batch. About
 *     0.1 s for a folder's nine apps, 1-2 s for every app from cold.
 */

/** Arguments: size, then app path and output path in turns. Each PNG is written whole or not at all. */
const DRAW_ICONS = `
ObjC.import("AppKit");
function run([size, ...paths]) {
  const n = Number(size);
  for (let i = 0; i < paths.length; i += 2) {
    const image = $.NSBitmapImageRep.alloc.initWithBitmapDataPlanesPixelsWidePixelsHighBitsPerSampleSamplesPerPixelHasAlphaIsPlanarColorSpaceNameBytesPerRowBitsPerPixel(null, n, n, 8, 4, true, false, $.NSDeviceRGBColorSpace, 0, 0);
    $.NSGraphicsContext.setCurrentContext($.NSGraphicsContext.graphicsContextWithBitmapImageRep(image));
    const icon = $.NSWorkspace.sharedWorkspace.iconForFile(paths[i]);
    icon.drawInRectFromRectOperationFraction($.NSMakeRect(0, 0, n, n), $.NSZeroRect, $.NSCompositingOperationCopy, 1);
    image.representationUsingTypeProperties($.NSBitmapImageFileTypePNG, $()).writeToFileAtomically(paths[i + 1], true);
  }
}`;

const BUILD_TIMEOUT_MS = 30_000;

function cacheDir(): string {
  return join(environment.supportPath, "app-icons");
}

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

/** Identifies the icon of this exact build of the app. Null when the bundle (or its Info.plist) is gone. */
export function currentIconKey(appPath: string, appearance = shownAppearance): string | null {
  try {
    return appIconKey(appPath, statSync(join(appPath, "Contents/Info.plist")).mtimeMs, appearance);
  } catch {
    return null;
  }
}

function cachePath(appPath: string, appearance?: string): string | null {
  const key = currentIconKey(appPath, appearance);
  return key && join(cacheDir(), `${key}.png`);
}

export function cachedAppIcon(appPath: string): string | null {
  const path = cachePath(appPath);
  return path && existsSync(path) ? path : null;
}

/** appPath → cached PNG, for every app that already has one. No subprocesses. */
export function lookupAppIcons(appPaths: Iterable<string>): Record<string, string> {
  const icons: Record<string, string> = {};
  for (const appPath of appPaths) {
    const path = cachedAppIcon(appPath);
    if (path) icons[appPath] = path;
  }
  return icons;
}

interface Missing {
  appPath: string;
  out: string;
}

function missingIcons(appPaths: string[], appearance?: string): Missing[] {
  mkdirSync(cacheDir(), { recursive: true });
  return appPaths
    .map((appPath) => ({ appPath, out: cachePath(appPath, appearance) }))
    .filter((x): x is Missing => x.out !== null && !existsSync(x.out));
}

const drawArgs = (missing: Missing[]) => [
  "-l",
  "JavaScript",
  "-e",
  DRAW_ICONS,
  String(APP_ICON_SIZE),
  ...missing.flatMap(({ appPath, out }) => [appPath, out]),
];

/** Build every icon in `appPaths` that isn't cached yet. Returns how many now are. */
export async function buildMissingAppIcons(appPaths: string[], appearance: string): Promise<number> {
  const missing = missingIcons(appPaths, appearance);
  if (missing.length === 0) return 0;
  await runAsync(BIN.osascript, drawArgs(missing), BUILD_TIMEOUT_MS);
  // Counted on disk: the script exits 0 even when it couldn't write a file.
  return missing.filter(({ out }) => existsSync(out)).length;
}

/** The blocking version, for a folder composite that has to be right in this frame. */
export function buildMissingAppIconsSync(appPaths: string[]): void {
  const missing = missingIcons(appPaths);
  if (missing.length > 0) run(BIN.osascript, drawArgs(missing));
}

/**
 * Remove cached icons no current app maps to: superseded by an app update or a
 * new appearance, or belonging to an uninstalled app.
 * Pass every app the config knows about, hidden ones included, so unhiding
 * never has to wait for a build.
 */
export function pruneAppIcons(appPaths: Iterable<string>): void {
  const dir = cacheDir();
  if (!existsSync(dir)) return;

  const wanted = new Set<string>();
  for (const appPath of appPaths) {
    const path = cachePath(appPath);
    if (!path) continue;
    wanted.add(path.slice(dir.length + 1));
  }

  try {
    for (const file of readdirSync(dir)) {
      if (wanted.has(file)) continue;
      try {
        unlinkSync(join(dir, file));
      } catch {
        /* already gone */
      }
    }
  } catch {
    /* best-effort */
  }
}
