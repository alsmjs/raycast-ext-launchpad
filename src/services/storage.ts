import { LocalStorage } from "@raycast/api";
import { migrateConfig } from "../core/migrate";
import { LaunchpadConfig } from "../core/types";

const CONFIG_KEY = "launchpad_config";
const ICON_APPEARANCE_KEY = "launchpad_icon_appearance";

export async function loadConfig(): Promise<LaunchpadConfig | null> {
  const raw = await LocalStorage.getItem<string>(CONFIG_KEY);
  if (!raw) return null;
  try {
    return migrateConfig(JSON.parse(raw));
  } catch {
    return null;
  }
}

export async function saveConfig(config: LaunchpadConfig): Promise<void> {
  await LocalStorage.setItem(CONFIG_KEY, JSON.stringify(config));
}

/** Which appearance the cached icons were drawn for, so the first paint can find them without asking the system. */
export async function loadIconAppearance(): Promise<string | undefined> {
  return LocalStorage.getItem<string>(ICON_APPEARANCE_KEY);
}

export async function saveIconAppearance(appearance: string): Promise<void> {
  await LocalStorage.setItem(ICON_APPEARANCE_KEY, appearance);
}
