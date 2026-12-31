import { Action, ActionPanel, confirmAlert, Grid, Icon } from "@raycast/api";
import { useMemo, useState } from "react";
import { unhideAll } from "../core/mutations";
import { searchEntries } from "../core/search";
import { Scope } from "../core/types";
import { logLaunch } from "../services/log";
import { mutate, retryLaunchpad, useLaunchpad } from "../store";
import { AppItem } from "./AppItem";
import { FolderItem } from "./FolderItem";
import { GlobalActions } from "./GlobalActions";
import { Mode, pluralizeApps } from "./mode";
import { useSelection } from "./useSelection";

const TOP_LEVEL: Scope = { kind: "uncategorized" };

export function TopGrid() {
  const { config, folderIcons, appIcons, loadError } = useLaunchpad();
  const [mode, setMode] = useState<Mode>("app");
  const selection = useSelection("uncategorized");
  const [selectedItemId, setSelectedItemId] = useState<string | undefined>();
  const [hasSearchText, setHasSearchText] = useState(false);

  // Multi-Move keeps the layout: a selection only makes sense within one bucket.
  const isSearching = hasSearchText && mode === "app";

  // Moving the cursor re-renders this component, through `selectedItemId`. Handing
  // React the same elements lets it skip every cell, ~100 of them with a full
  // action panel each — including right after launch, when Raycast reports the
  // first selection while it is still drawing icons.
  const cells = useMemo(() => {
    if (!config) return null;

    const leaveMultiMove = () => {
      selection.clear();
      setMode("app");
    };

    // Apps only, wherever they live. Raycast filters and ranks them, by title and
    // keywords, so nothing here depends on what was typed.
    if (isSearching) {
      return searchEntries(config).map(({ app, scope }) => (
        <AppItem
          key={app.bundleId}
          app={app}
          iconPath={appIcons[app.path]}
          scope={scope}
          isSearchResult
          mode={mode}
          config={config}
          selection={selection}
          onDone={leaveMultiMove}
        />
      ));
    }

    return (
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
                mode={mode}
                config={config}
                selection={selection}
                onDone={leaveMultiMove}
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
                  <Action title="Unhide All" icon={Icon.Eye} onAction={() => confirmUnhideAll(config.hidden.length)} />
                  <GlobalActions />
                </ActionPanel>
              }
            />
          </Grid.Section>
        )}

        {config.folders.length === 0 && config.uncategorized.length === 0 && <Grid.EmptyView title="No apps yet" />}
      </>
    );
  }, [config, folderIcons, appIcons, mode, selection, isSearching]);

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

  return (
    <Grid
      columns={8}
      // Zero, not Small: Raycast aligns an item's title to the *cell* edge while
      // `inset` pulls the content inward, so any inset shows up as the title
      // sitting visibly left of the icon. Letting the content fill the cell puts
      // the two edges back together. (macOS icon assets carry their own internal
      // padding, so a little offset remains and can't be removed for fileIcons.)
      inset={Grid.Inset.Zero}
      // See FolderGrid: keeps the cursor on an app after a reorder.
      selectedItemId={selectedItemId}
      onSelectionChange={(id) => {
        if (id) logLaunch();
        setSelectedItemId(id ?? undefined);
      }}
      navigationTitle={
        isMulti ? `Multi-Move${selection.count > 0 ? ` — ${selection.count} selected` : ""}` : "Launchpad"
      }
      searchBarPlaceholder={isMulti ? "Select apps to bulk-move…" : "Search apps…"}
      // Listening turns Raycast's own filtering off unless it is asked for.
      filtering
      onSearchTextChange={(text) => setHasSearchText(text.trim() !== "")}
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
      {cells}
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
