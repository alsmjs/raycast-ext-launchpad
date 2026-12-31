import { getApplications } from "@raycast/api";
import { existsSync } from "fs";
import { dedupeInstalled, InstalledApp } from "../core/sync";
import { timed } from "./proc";

export const isOnDisk = (path: string): boolean => existsSync(path);

/**
 * Raycast's own list is the only source for which apps exist and what they are
 * called. It answers from its index in 1–3 ms, so it is asked on every open.
 */
export async function listInstalled(): Promise<InstalledApp[]> {
  const applications = await timed("getApplications", () => getApplications());

  // Raycast answers with an empty list when its own index fails or isn't built
  // yet. No Mac has zero apps, and a first run would store an empty layout.
  if (applications.length === 0) throw new Error("Raycast returned no applications");

  // Checked before the dedupe, so a stale path can't win over the real copy.
  const installed = applications.filter((a) => a.bundleId && isOnDisk(a.path));

  return dedupeInstalled(
    installed.map((a) => ({
      bundleId: a.bundleId!,
      name: a.name,
      localizedName: a.localizedName ?? a.name,
      path: a.path,
    })),
  );
}
