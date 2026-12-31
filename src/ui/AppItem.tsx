import { Action, ActionPanel, Grid, Icon, Keyboard, showHUD, showToast, useNavigation } from "@raycast/api";
import { centreTitle } from "../core/centreTitle";
import { newId } from "../core/id";
import { createFolder, hideApps, moveApps, reorderApp, toggleSystemProxyInjection } from "../core/mutations";
import { AppEntry, isOverrideActive, LaunchpadConfig, Scope } from "../core/types";
import { launchApp } from "../services/launcher";
import { mutate } from "../store";
import { FolderNameForm } from "./FolderNameForm";
import { GlobalActions } from "./GlobalActions";
import { pluralizeAppsTitleCase } from "./mode";
import { MoveToFolderAction } from "./MoveToFolderAction";
import { Selection } from "./useSelection";

/** What an accessory takes from the title's line: 16 px, and 6 px around it. */
const CHECKMARK_WIDTH = 22;

/**
 * One app cell, shared by the top-level grid, the folder grid and the search
 * results. What an app can do follows from where it lives, i.e. from `scope`.
 */
export function AppItem({
  app,
  scope,
  config,
  iconPath,
  isSearchResult = false,
  multiMove,
}: {
  app: AppEntry;
  /** Cached high-res PNG, once it has been built. */
  iconPath: string | undefined;
  /** Null for a hidden app, which only shows up in search: it has no place in the layout to act on. */
  scope: Scope | null;
  /** The layout isn't on screen while searching, so moving left or right would do nothing visible. */
  isSearchResult?: boolean;
  config: LaunchpadConfig;
  /** Set in Multi-Move. `onDone` leaves it: back to Apps mode at the top level, out of a folder. */
  multiMove?: { selection: Selection; onDone: () => void };
}) {
  const { push } = useNavigation();

  const override = config.launchOverrides[app.bundleId];
  // Two different questions. `injects` drives the 🌐 marker: will this launch
  // carry *any* injected environment? `proxyOn` drives the toggle, which only
  // ever controls the proxy half — keying it on `injects` would flip the label
  // for an app that has custom env but no proxy, and pressing it would then do
  // the opposite of what it says.
  const injects = isOverrideActive(override);
  const proxyOn = override?.injectSystemProxy === true;
  const inFolder = scope?.kind === "folder";
  const isSelected = multiMove?.selection.has(app.bundleId);

  return (
    <Grid.Item
      // Its own id, or the cursor would stay on this app when the results replace
      // the layout instead of going to the best match.
      id={isSearchResult ? `search:${app.bundleId}` : app.bundleId}
      // The globe marks an app that launches with an injected environment.
      // A title prefix rather than an `accessory`: no extra render node, no
      // change to the cell's height, and Raycast still substring-matches the
      // name in the search bar.
      title={centreTitle(injects ? `🌐 ${app.name}` : app.name, {
        beside: isSelected ? CHECKMARK_WIDTH : 0,
        searched: isSearchResult,
      })}
      // `Application.name` is the English bundle name; `app.name` is what macOS
      // displays. Without this, a localized app ("密码") is unreachable by typing
      // the name printed in its own docs ("Passwords").
      keywords={app.systemName ? [app.systemName] : undefined}
      // Our own copy rather than `fileIcon`, which Raycast 2 renders too small for
      // a grid cell. `fileIcon` remains the fallback until the PNG exists.
      content={iconPath ? { source: iconPath } : { fileIcon: app.path }}
      accessory={isSelected ? { icon: Icon.CheckCircle, tooltip: "Selected" } : undefined}
      actions={
        <ActionPanel>
          {multiMove && scope ? (
            <MultiMoveActions app={app} scope={scope} config={config} {...multiMove} />
          ) : (
            <>
              <Action title="Open" icon={Icon.ArrowRight} onAction={() => launch(app, config)} />

              {/* Position #2 keeps ⌘↵ (Raycast assigns it automatically) on the
                  harmless submenu it has always been on. */}
              {scope && (
                <MoveToFolderAction
                  title="Move to Folder"
                  folders={config.folders}
                  excludeFolderId={inFolder ? scope.folderId : undefined}
                  onMove={(folderId) => mutate((c) => moveApps(c, [app.bundleId], { kind: "folder", folderId }))}
                />
              )}

              <ActionPanel.Section title="Launch">
                <Action
                  title={proxyOn ? "Disable System Proxy Injection" : "Enable System Proxy Injection"}
                  icon={Icon.Globe}
                  // ⌘P is reserved by Raycast for the search-bar dropdown.
                  shortcut={{ modifiers: ["cmd", "shift"], key: "p" }}
                  onAction={() => toggleProxyInjection(app, proxyOn)}
                />
              </ActionPanel.Section>

              {scope && (
                <ActionPanel.Section title="Organize">
                  {inFolder && (
                    <Action
                      title="Move to Top Level"
                      icon={Icon.ArrowUp}
                      onAction={() => mutate((c) => moveApps(c, [app.bundleId], { kind: "uncategorized" }))}
                    />
                  )}
                  {!isSearchResult && (
                    <>
                      <Action
                        title="Move App Left"
                        icon={Icon.ArrowLeft}
                        shortcut={{ modifiers: ["opt", "shift"], key: "arrowLeft" }}
                        onAction={() => mutate((c) => reorderApp(c, scope, app.bundleId, -1))}
                      />
                      <Action
                        title="Move App Right"
                        icon={Icon.ArrowRight}
                        shortcut={{ modifiers: ["opt", "shift"], key: "arrowRight" }}
                        onAction={() => mutate((c) => reorderApp(c, scope, app.bundleId, 1))}
                      />
                    </>
                  )}
                  <Action
                    title="Hide App"
                    icon={Icon.EyeDisabled}
                    style={Action.Style.Destructive}
                    onAction={() => mutate((c) => hideApps(c, [app.bundleId]))}
                  />
                  {!inFolder && (
                    <Action
                      title="Create New Folder"
                      icon={Icon.NewFolder}
                      shortcut={Keyboard.Shortcut.Common.New}
                      onAction={() =>
                        push(
                          <FolderNameForm
                            submitTitle="Create"
                            onSubmit={(name) => mutate((c) => createFolder(c, newId(), name))}
                          />,
                        )
                      }
                    />
                  )}
                </ActionPanel.Section>
              )}

              <GlobalActions />
            </>
          )}
        </ActionPanel>
      }
    />
  );
}

function MultiMoveActions({
  app,
  scope,
  config,
  selection,
  onDone,
}: {
  app: AppEntry;
  scope: Scope;
  config: LaunchpadConfig;
  selection: Selection;
  onDone: () => void;
}) {
  const { push } = useNavigation();

  const inFolder = scope.kind === "folder";
  const bucket =
    scope.kind === "folder" ? (config.folders.find((f) => f.id === scope.folderId)?.apps ?? []) : config.uncategorized;
  const count = selection.count;
  const label = pluralizeAppsTitleCase(count);

  /** Snapshot the ids before mutating — the bucket is about to change under us. */
  const withSelected = (run: (bundleIds: string[]) => void) => () => {
    const ids = selection.ordered(bucket);
    if (ids.length === 0) return;
    run(ids);
    selection.clear();
  };

  return (
    <>
      <Action
        title={selection.has(app.bundleId) ? "Deselect" : "Select"}
        icon={Icon.CheckList}
        onAction={() => selection.toggle(app.bundleId)}
      />
      {/* Position #2 — Raycast assigns ⌘↵ here. */}
      <Action title="Done" icon={Icon.Checkmark} onAction={onDone} />
      <Action
        title="Select All"
        icon={Icon.CheckList}
        onAction={() => selection.selectAll(bucket.map((a) => a.bundleId))}
      />
      <Action title="Deselect All" icon={Icon.XMarkCircle} onAction={selection.clear} />

      {count > 0 && (
        <ActionPanel.Section title={`${count} selected`}>
          {inFolder && (
            <Action
              title={`Move ${label} to Top Level`}
              icon={Icon.ArrowUp}
              onAction={withSelected((ids) => mutate((c) => moveApps(c, ids, { kind: "uncategorized" })))}
            />
          )}
          <MoveToFolderAction
            title={`Move ${label} to Folder`}
            folders={config.folders}
            excludeFolderId={inFolder ? scope.folderId : undefined}
            onMove={(folderId) =>
              withSelected((ids) => mutate((c) => moveApps(c, ids, { kind: "folder", folderId })))()
            }
          />
          <Action
            title={`Move ${label} to New Folder…`}
            icon={Icon.NewFolder}
            shortcut={Keyboard.Shortcut.Common.New}
            onAction={() =>
              push(
                <FolderNameForm
                  submitTitle="Create"
                  onSubmit={(name) =>
                    withSelected((ids) =>
                      mutate((c) => moveApps(c, ids, { kind: "newFolder", folderId: newId(), name })),
                    )()
                  }
                />,
              )
            }
          />
        </ActionPanel.Section>
      )}

      <GlobalActions />
    </>
  );
}

// ── Handlers ───────────────────────────────────────────────────────────────

async function launch(app: AppEntry, config: LaunchpadConfig): Promise<void> {
  const override = config.launchOverrides[app.bundleId];
  const outcome = await launchApp(app, override);
  const injected = override?.injectSystemProxy ? "system proxy" : "custom environment";
  await showHUD(outcome === "injected" ? `Opened ${app.name} with ${injected}` : `Opened ${app.name}`);
}

/** Only reassures that the toggle worked; a toast is too small to explain a running app or a missing proxy. */
async function toggleProxyInjection(app: AppEntry, wasOn: boolean): Promise<void> {
  mutate((c) => toggleSystemProxyInjection(c, app.bundleId));
  await showToast(
    wasOn
      ? { title: "Proxy injection disabled" }
      : { title: "Proxy injection enabled", message: "Sets HTTP(S)_PROXY, NO_PROXY when opened" },
  );
}
