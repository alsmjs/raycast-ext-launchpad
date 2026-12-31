import { LocalStorage } from "@raycast/api";
import { migrateConfig } from "../core/migrate";
import { LaunchpadConfig } from "../core/types";

const CONFIG_KEY = "launchpad_config";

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
