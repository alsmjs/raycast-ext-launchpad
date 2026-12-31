import { AppEntry, LaunchpadConfig, Scope } from "./types";

export interface SearchEntry {
  app: AppEntry;
  /** Where the app lives, or null for a hidden one: it isn't in the layout, so it can't be moved. */
  scope: Scope | null;
}

/**
 * Every app a search from the top level can find: folders are flattened and
 * hidden apps included, like Raycast's own app search. Raycast matches and ranks
 * the result; this order only decides ties, so hidden apps come last.
 */
export function searchEntries(config: LaunchpadConfig): SearchEntry[] {
  return [
    ...config.uncategorized.map((app) => ({ app, scope: { kind: "uncategorized" } as const })),
    ...config.folders.flatMap((f) =>
      f.apps.map((app) => ({ app, scope: { kind: "folder", folderId: f.id } as const })),
    ),
    ...config.hidden.map((app) => ({ app, scope: null })),
  ];
}
