import { Action, ActionPanel, confirmAlert, Grid, Icon } from "@raycast/api";
import { useState } from "react";
import { unhideAll } from "../core/mutations";
import { Scope } from "../core/types";
import { logLaunch } from "../services/log";
import { mutate, retryLaunchpad, useLaunchpad } from "../store";
import { AppItem } from "./AppItem";
import { FolderItem } from "./FolderItem";
import { GlobalActions } from "./GlobalActions";
import { Mode, pluralizeApps } from "./mode";
import { SearchResults, useAppSearch } from "./search";
import { useSelection } from "./useSelection";

const TOP_LEVEL: Scope = { kind: "uncategorized" };

export function TopGrid() {
  const { config, folderIcons, appIcons, loadError } = useLaunchpad();
  const [mode, setMode] = useState<Mode>("app");
  const selection = useSelection("uncategorized");
  const { isSearching, searchProps } = useAppSearch();

  if (loadError) {
    return (
      <Grid>
        <Grid.EmptyView
          icon={Icon.ExclamationMark}
          title="Couldn't load your applications"
          description={loadError}
          actions={
            <ActionPanel>
              <Action title="Try Again" icon={Icon.ArrowClockwise} onAction={retryLaunchpad} />
            </ActionPanel>
          }
        />
      </Grid>
    );
  }
  if (!config) return <Grid isLoading />;

  const isMulti = mode === "multi";
  const leaveMultiMove = () => {
    selection.clear();
    setMode("app");
  };

  return (
    // No `selectedItemId`: Raycast keeps the cursor on an app that moves by itself.
    // Setting it pins the cursor during a search, and when nothing matches Raycast
    // 2.18.1 swallows every ⌘ shortcut, waiting for the pinned item to come back.
    <Grid
      columns={8}
      // Zero, not Small: Raycast aligns an item's title to the *cell* edge while
      // `inset` pulls the content inward, so any inset shows up as the title
      // sitting visibly left of the icon. Letting the content fill the cell puts
      // the two edges back together. (macOS icon assets carry their own internal
      // padding, so a little offset remains and can't be removed for fileIcons.)
      inset={Grid.Inset.Zero}
      onSelectionChange={(id) => {
        if (id) logLaunch();
      }}
      navigationTitle={
        isMulti ? `Multi-Move${selection.count > 0 ? ` — ${selection.count} selected` : ""}` : "Launchpad"
      }
      searchBarPlaceholder={isMulti ? "Select apps to bulk-move…" : "Search apps…"}
      {...searchProps}
      searchBarAccessory={
        <Grid.Dropdown
          tooltip="Mode"
          value={mode}
          onChange={(value) => {
            if (value !== mode) selection.clear();
            setMode(value as Mode);
          }}
        >
          <Grid.Dropdown.Item title="Apps" value="app" />
          <Grid.Dropdown.Item title="Multi-Move" value="multi" />
        </Grid.Dropdown>
      }
      actions={
        <ActionPanel>
          <GlobalActions />
        </ActionPanel>
      }
    >
      {isSearching ? (
        <SearchResults mode={mode} config={config} appIcons={appIcons} />
      ) : (
        <>
          {config.folders.length > 0 && (
            <Grid.Section title="Folders">
              {config.folders.map((folder) => (
                <FolderItem
                  key={folder.id}
                  folder={folder}
                  mode={mode}
                  iconPath={folderIcons[folder.id]}
                  firstAppIconPath={folder.apps[0] && appIcons[folder.apps[0].path]}
                  // Entering a folder in Multi-Move moves the selection scope with it.
                  onOpen={selection.clear}
                />
              ))}
            </Grid.Section>
          )}

          {config.uncategorized.length > 0 && (
            <Grid.Section title="Apps">
              {config.uncategorized.map((app) => (
                <AppItem
                  key={app.bundleId}
                  app={app}
                  iconPath={appIcons[app.path]}
                  scope={TOP_LEVEL}
                  config={config}
                  multiMove={isMulti ? { selection, onDone: leaveMultiMove } : undefined}
                />
              ))}
            </Grid.Section>
          )}

          {config.hidden.length > 0 && (
            <Grid.Section title="">
              <Grid.Item
                id="hidden"
                title={`${config.hidden.length} hidden ${config.hidden.length === 1 ? "app" : "apps"}`}
                content={Icon.Eye}
                actions={
                  <ActionPanel>
                    <Action
                      title="Unhide All"
                      icon={Icon.Eye}
                      onAction={() => confirmUnhideAll(config.hidden.length)}
                    />
                    <GlobalActions />
                  </ActionPanel>
                }
              />
            </Grid.Section>
          )}

          {config.folders.length === 0 && config.uncategorized.length === 0 && <Grid.EmptyView title="No apps yet" />}
        </>
      )}
    </Grid>
  );
}

/** Hiding them again would have to be done one by one, so ask first. */
async function confirmUnhideAll(count: number): Promise<void> {
  const confirmed = await confirmAlert({
    title: `Unhide ${pluralizeApps(count)}?`,
    message: "This empties the hidden list.",
    icon: Icon.Eye,
    primaryAction: { title: "Unhide All" },
  });
  if (confirmed) mutate(unhideAll);
}
