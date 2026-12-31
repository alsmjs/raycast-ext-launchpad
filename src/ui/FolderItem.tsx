import { Action, ActionPanel, Alert, confirmAlert, Grid, Icon, Keyboard, useNavigation } from "@raycast/api";
import { newId } from "../core/id";
import { createFolder, deleteFolder, moveFolder, renameFolder } from "../core/mutations";
import { Folder } from "../core/types";
import { CardImage } from "../services/cards";
import { mutate } from "../store";
import { FolderGrid } from "./FolderGrid";
import { FolderNameForm } from "./FolderNameForm";
import { GlobalActions } from "./GlobalActions";
import { Mode, pluralizeApps } from "./mode";

export function FolderItem({
  folder,
  mode,
  card,
  onOpen,
}: {
  folder: Folder;
  mode: Mode;
  /** Icons, name and count in one picture, once it has been drawn. */
  card: CardImage | undefined;
  onOpen: () => void;
}) {
  const { push } = useNavigation();

  const open = () => {
    onOpen();
    push(<FolderGrid folderId={folder.id} mode={mode} />);
  };

  return (
    <Grid.Item
      id={folder.id}
      content={card ? { source: card } : Icon.Folder}
      title={card ? undefined : folder.name}
      actions={
        <ActionPanel>
          <Action title="Open Folder" icon={Icon.Folder} onAction={open} />

          {/* In Multi-Move a folder is purely a navigation target — entering it
              switches the selection scope to that folder's apps. */}
          {mode === "app" && (
            <>
              <ActionPanel.Section title="Organize">
                <Action
                  title="Rename Folder"
                  icon={Icon.Pencil}
                  // Raycast suggests ⌘R for Refresh, but rename has been on ⌘R in
                  // this extension since day one and is used far more often here.
                  // The rescan action takes ⌘⇧R instead.
                  // eslint-disable-next-line @raycast/prefer-common-shortcut
                  shortcut={{ modifiers: ["cmd"], key: "r" }}
                  onAction={() =>
                    push(
                      <FolderNameForm
                        submitTitle="Rename"
                        defaultValue={folder.name}
                        onSubmit={(name) => mutate((c) => renameFolder(c, folder.id, name))}
                      />,
                    )
                  }
                />
                <Action
                  title="Move Folder Left"
                  icon={Icon.ArrowLeft}
                  shortcut={{ modifiers: ["opt", "shift"], key: "arrowLeft" }}
                  onAction={() => mutate((c) => moveFolder(c, folder.id, -1))}
                />
                <Action
                  title="Move Folder Right"
                  icon={Icon.ArrowRight}
                  shortcut={{ modifiers: ["opt", "shift"], key: "arrowRight" }}
                  onAction={() => mutate((c) => moveFolder(c, folder.id, 1))}
                />
                <Action
                  title="Delete Folder"
                  icon={Icon.Trash}
                  style={Action.Style.Destructive}
                  shortcut={{ modifiers: ["ctrl"], key: "x" }}
                  onAction={() => confirmDelete(folder)}
                />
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
              </ActionPanel.Section>
              <GlobalActions />
            </>
          )}
        </ActionPanel>
      }
    />
  );
}

/** There is no undo, so ask first, unless the folder is empty. */
async function confirmDelete(folder: Folder): Promise<void> {
  const confirmed =
    folder.apps.length === 0 ||
    (await confirmAlert({
      title: `Delete “${folder.name}”?`,
      message: `${pluralizeApps(folder.apps.length)} will move to the top level.`,
      icon: Icon.Trash,
      primaryAction: { title: "Delete", style: Alert.ActionStyle.Destructive },
    }));
  if (confirmed) mutate((c) => deleteFolder(c, folder.id));
}
