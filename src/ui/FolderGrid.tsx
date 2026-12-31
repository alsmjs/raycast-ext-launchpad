import { ActionPanel, Grid, useNavigation } from "@raycast/api";
import { useEffect } from "react";
import { Scope } from "../core/types";
import { useLaunchpad } from "../store";
import { AppItem } from "./AppItem";
import { GlobalActions } from "./GlobalActions";
import { Mode, pluralizeApps } from "./mode";
import { SearchResults, useAppSearch } from "./search";
import { useSelection } from "./useSelection";

/**
 * A folder's contents.
 *
 * Note what isn't here: a local copy of the config. This screen reads the same
 * store as the top-level grid, so a background sync that lands while the user is
 * in here shows up immediately instead of being clobbered by their next edit.
 */
export function FolderGrid({ folderId, mode }: { folderId: string; mode: Mode }) {
  const { pop } = useNavigation();
  const { config, appIcons } = useLaunchpad();
  const selection = useSelection(folderId);
  const { isSearching, searchProps } = useAppSearch();

  const folder = config?.folders.find((f) => f.id === folderId);

  // Deleting the folder from underneath this screen (or uninstalling its last
  // app during a sync) leaves nothing to show. Popping has to happen as an
  // effect, not during render.
  useEffect(() => {
    if (config && !folder) pop();
  }, [config, folder]);

  if (!config || !folder) return <Grid />;

  const isMulti = mode === "multi";
  const scope: Scope = { kind: "folder", folderId };
  const leaveMultiMove = () => {
    selection.clear();
    pop();
  };

  return (
    <Grid
      columns={8}
      inset={Grid.Inset.Zero} // see TopGrid for why Zero
      navigationTitle={
        isMulti ? `${folder.name} — Multi-Move${selection.count > 0 ? ` (${selection.count})` : ""}` : folder.name
      }
      searchBarPlaceholder={isMulti ? `Select apps in ${folder.name} to bulk-move…` : "Search apps…"}
      {...searchProps}
      actions={
        <ActionPanel>
          <GlobalActions />
        </ActionPanel>
      }
    >
      {isSearching ? (
        <SearchResults mode={mode} config={config} appIcons={appIcons} />
      ) : (
        <Grid.Section title={folder.name} subtitle={pluralizeApps(folder.apps.length)}>
          {folder.apps.map((app) => (
            <AppItem
              key={app.bundleId}
              app={app}
              iconPath={appIcons[app.path]}
              scope={scope}
              config={config}
              multiMove={isMulti ? { selection, onDone: leaveMultiMove } : undefined}
            />
          ))}
        </Grid.Section>
      )}
    </Grid>
  );
}
