import { environment } from "@raycast/api";
import crypto from "crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { CELL, compositeCells } from "../core/composite";
import { folderIconKey, iconSourcePaths } from "../core/iconCache";
import { cachedAppIcon, currentIconKey } from "./appIcon";
import { icnsToPngSync } from "./icns";

/**
 * Composite folder icons, built on demand and cached on disk.
 *
 * The cache lives in `environment.supportPath` rather than `os.tmpdir()`: macOS
 * wipes the temp directory on reboot and after extended idle, which meant every
 * folder icon was rebuilt from scratch far more often than it had any reason to
 * be. Persisting them is what makes the hot path ("open → enter a folder →
 * launch") consistently fast. The cost is that orphans now accumulate forever,
 * so `pruneIconCache` exists to sweep them.
 */
// Resolved lazily rather than at module scope, so importing this file never
// depends on when Raycast populates `environment`.
function cacheDir(): string {
  return join(environment.supportPath, "folder-icons");
}

function cacheFile(folderId: string, appPaths: string[]): string {
  const iconKeys = iconSourcePaths(appPaths).map((path) => currentIconKey(path) ?? path);
  return `${folderIconKey(folderId, iconKeys)}.png`;
}

/**
 * One `stat` per app in the composite and an `existsSync`, no subprocess. This is
 * what the first paint calls, which is why it has to stay this cheap.
 */
export function cachedFolderIcon(folderId: string, appPaths: string[]): string | null {
  if (appPaths.length === 0) return null;
  const path = join(cacheDir(), cacheFile(folderId, appPaths));
  return existsSync(path) ? path : null;
}

/**
 * The image for one cell: the app's cached icon, else extracted on the spot. Null
 * when the app has no `.icns`; throws when it has one that couldn't be converted.
 */
function cellImage(appPath: string): Buffer | null {
  const cached = cachedAppIcon(appPath);
  if (cached) return readFileSync(cached);

  const out = join(tmpdir(), `lp_icon_${crypto.randomUUID()}.png`);
  try {
    const result = icnsToPngSync(appPath, CELL, out);
    if (result === "failed") throw new Error(`couldn't convert the icon of ${appPath}`);
    return result === "ok" ? readFileSync(out) : null;
  } finally {
    try {
      unlinkSync(out);
    } catch {
      /* sips may never have created it */
    }
  }
}

/**
 * Blocking on purpose: after a user mutation the composite has to be correct in
 * the *same* render as the config change. Drawing from the app-icon cache takes
 * ~15ms for nine apps; only an app that isn't in it yet costs a subprocess.
 *
 * Returns null, and caches nothing, if any icon failed to convert: a composite
 * with a hole in it would otherwise be served until the folder next changed.
 * Written under a temporary name and renamed, for the same reason as app icons.
 */
export function buildFolderIcon(folderId: string, appPaths: string[]): string | null {
  if (appPaths.length === 0) return null;
  const out = join(cacheDir(), cacheFile(folderId, appPaths));

  try {
    const image = compositeCells(iconSourcePaths(appPaths).map(cellImage));
    mkdirSync(cacheDir(), { recursive: true });
    writeFileSync(`${out}.tmp`, image);
    renameSync(`${out}.tmp`, out);
    return out;
  } catch {
    return null;
  }
}

/**
 * Drop every cached composite that no folder currently wants.
 *
 * The cache key covers the folder's top nine apps in order, so each reorder,
 * membership change or app update leaves the previous PNG behind. That was
 * self-correcting while the cache lived in the temp directory; now that it
 * persists, it needs sweeping. Called once after first paint, off the hot path.
 */
export function pruneIconCache(folders: { id: string; apps: { path: string }[] }[]): void {
  const dir = cacheDir();
  if (!existsSync(dir)) return;

  const wanted = new Set(
    folders
      .filter((f) => f.apps.length > 0)
      .map((f) =>
        cacheFile(
          f.id,
          f.apps.map((a) => a.path),
        ),
      ),
  );

  try {
    for (const file of readdirSync(dir)) {
      if (wanted.has(file)) continue;
      try {
        unlinkSync(join(dir, file));
      } catch {
        /* another window may have removed it already */
      }
    }
  } catch {
    /* the whole sweep is best-effort */
  }
}
