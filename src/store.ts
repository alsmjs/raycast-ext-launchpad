import { showToast, Toast } from "@raycast/api";
import { useSyncExternalStore } from "react";
import { cardsFor, changedCards } from "./core/cards";
import { mergeInstalled } from "./core/sync";
import { emptyConfig, LaunchpadConfig } from "./core/types";
import { isOnDisk, listInstalled } from "./services/applications";
import {
  buildCards,
  buildCardsSync,
  CardImage,
  getIconAppearance,
  lookupCards,
  pruneCards,
  setIconAppearance,
  systemIconAppearance,
} from "./services/cards";
import { importLayout } from "./services/launchpadDb";
import { log, markLaunch, pruneLog } from "./services/log";
import { loadConfig, loadIconAppearance, saveConfig, saveIconAppearance } from "./services/storage";
import { timed } from "./services/proc";

/**
 * The single source of truth for the whole command.
 *
 * It lives outside React on purpose. Raycast's `push()` stores the JSX element
 * it was handed, so a pushed screen keeps whatever props it was created with and
 * never re-renders when its parent's state moves — and a Context provider can't
 * reach it either, since the navigation container renders it outside our tree.
 * The previous design worked around that by having `FolderGrid` hold its own
 * copy of the config and push the whole thing back up, which meant a background
 * sync that landed while the user was inside a folder got silently reverted by
 * their next action.
 *
 * An external store sidesteps all of it: every screen subscribes to the same
 * state regardless of where it sits in the navigation stack, and `mutate` takes
 * an updater, so "overwrite the world with my stale snapshot" is not expressible.
 */

export interface LaunchpadState {
  config: LaunchpadConfig | null;
  /** Card id → its picture. A cell without one shows the plain icon and a title. */
  cards: Record<string, CardImage>;
  /**
   * Set only when there is no config to show at all — a first run whose import
   * failed. Without it the grid would spin forever. A failed sync over an
   * existing config is not a load error: the cached layout is still correct
   * enough to use, so that case only goes to the log.
   */
  loadError: string | null;
}

let state: LaunchpadState = { config: null, cards: {}, loadError: null };
const listeners = new Set<() => void>();

function setState(patch: Partial<LaunchpadState>): void {
  state = { ...state, ...patch };
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useLaunchpad(): LaunchpadState {
  return useSyncExternalStore(subscribe, () => state);
}

// ── Mutations ──────────────────────────────────────────────────────────────

/**
 * The only way to change the config. Takes an updater rather than a value, so a
 * caller can never write back a stale snapshot.
 *
 * The `next === current` check is what makes the pure mutations in
 * `core/mutations.ts` pay off: holding ⌥⇧← on the first app produces no render,
 * no drawing and no write.
 *
 * Drawing blocks on purpose: moving an app and watching the folder catch up a beat
 * later is the thing this codebase refuses to ship.
 */
export function mutate(update: (config: LaunchpadConfig) => LaunchpadConfig): void {
  const current = state.config;
  if (!current) return;

  const next = update(current);
  if (next === current) return;

  const cards = cardsFor(next);
  buildCardsSync(changedCards(cardsFor(current), cards));
  setState({ config: next, cards: lookupCards(cards) });

  saveConfig(next).catch(() => showToast({ style: Toast.Style.Failure, title: "Layout not saved" }));
}

// ── Startup ────────────────────────────────────────────────────────────────

let started = false;

/**
 * Idempotent within a launch. (Each launch gets a fresh module instance —
 * verified on Raycast 2, where commands run as workers inside the shared
 * "Raycast Backend" process — so this guard only ever dedupes calls within one
 * session.)
 */
export function startLaunchpad(): void {
  if (started) return;
  started = true;
  void bootstrap();
}

/** For the "Try Again" action on a failed first run. */
export function retryLaunchpad(): void {
  started = false;
  setState({ loadError: null });
  startLaunchpad();
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

async function bootstrap(): Promise<void> {
  try {
    const [cached, iconAppearance] = await Promise.all([loadConfig(), loadIconAppearance()]);
    if (iconAppearance) setIconAppearance(iconAppearance);
    markLaunch("config");

    if (cached) {
      // Paint from cache first, then ask Raycast what is installed.
      setState({ config: cached, cards: lookupCards(cardsFor(cached)) });
      markLaunch("list");
      // Logged only: nothing is lost, and the next launch tries again.
      await syncInstalled().catch((error) => log(`sync failed: ${errorMessage(error)}`));
      markLaunch("sync");
    } else {
      // First ever launch: import the layout from the real Launchpad database.
      const installed = await listInstalled();
      const config: LaunchpadConfig = { ...emptyConfig(), ...importLayout(installed) };
      setState({ config, cards: lookupCards(cardsFor(config)) });
      await saveConfig(config);
    }
  } catch (error) {
    // Deliberately nothing is saved here. Persisting an empty config would make
    // every later launch take the "cached" branch and never attempt the
    // Launchpad import again.
    if (!state.config) setState({ loadError: errorMessage(error) });
    return;
  }

  await fillMissingCards();
  // Guarded: without a config, a sweep would wipe the whole cache.
  if (state.config) pruneCards(cardsFor(state.config));
  pruneLog();
}

/**
 * Draw the cards that aren't cached: all of them on a cold cache or when the icon
 * appearance changed in System Settings. In the second case the old set stays on
 * screen until the new one is ready. Returns whether any card changed.
 */
async function fillMissingCards(): Promise<boolean> {
  const config = state.config;
  if (!config) return false;

  const appearance = await systemIconAppearance();
  const restyled = appearance !== getIconAppearance();
  const label = restyled ? `redraw cards as ${appearance}` : "build cards";
  const built = await timed(label, () => buildCards(cardsFor(config), appearance));

  if (!state.config || (!restyled && built === 0)) return false;

  setIconAppearance(appearance);
  const cards = cardsFor(state.config);
  // For what the user moved in the meantime, which was drawn in the old appearance.
  if (restyled) buildCardsSync(cards);
  setState({ cards: lookupCards(cards) });
  if (restyled) await saveIconAppearance(appearance);
  return true;
}

// ── System sync ────────────────────────────────────────────────────────────

/** Follow Raycast's list of installed apps. Returns whether the layout changed. */
async function syncInstalled(): Promise<boolean> {
  const installed = await listInstalled();

  if (!state.config) return false;
  const draft = mergeInstalled(state.config, installed, isOnDisk);
  if (draft === state.config) return false;
  // Drawn first, so a new app doesn't show up as a placeholder.
  await buildCards(cardsFor(draft), getIconAppearance());

  // Merged again: the user may have moved things while the cards were drawn.
  const next = mergeInstalled(state.config, installed, isOnDisk);
  const cards = cardsFor(next);
  buildCardsSync(changedCards(cardsFor(draft), cards));
  setState({ config: next, cards: lookupCards(cards) });
  await saveConfig(next);
  return true;
}

/**
 * What every open does, on demand: for an app installed while the grid is open,
 * a changed system language or icon appearance, or an icon that is missing.
 */
export async function rescanApplications(): Promise<void> {
  const toast = await showToast({ style: Toast.Style.Animated, title: "Rescanning applications…" });
  try {
    const changed = await syncInstalled();
    const cardsChanged = await fillMissingCards();
    toast.style = Toast.Style.Success;
    toast.title = changed || cardsChanged ? "Applications updated" : "Already up to date";
  } catch (error) {
    toast.style = Toast.Style.Failure;
    toast.title = "Rescan failed";
    toast.message = errorMessage(error);
  }
}
