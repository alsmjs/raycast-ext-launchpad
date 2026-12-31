import { open } from "@raycast/api";
import { parseScutilProxy, proxyEnv, SystemProxy } from "../core/proxy";
import { AppEntry, LaunchOverride } from "../core/types";
import { BIN, run, runAsync } from "./proc";

/**
 * Launching apps, with optional environment injection.
 *
 * The interesting constraint: Raycast's `open()` — and `LSOpen` underneath it —
 * hands the app launchd's environment, not ours, so there is no way to pass a
 * variable through it. `open(1)`, however, takes `--env NAME=VALUE`, and the app
 * it starts is owned by launchd rather than being our child. That gets the
 * variables in while keeping every LaunchServices behaviour intact (activating
 * an existing window, the Dock icon, activation policy, sandbox setup) and
 * without any `detached`/`unref` games around how Raycast reaps extensions.
 *
 * The one thing `open --env` cannot do is inject into an app that is *already
 * running*: it prints "additional environment variables could not be set" to
 * stderr — and still exits 0, so the exit code can't be trusted. We check with
 * `lsappinfo` up front instead.
 */

export type LaunchOutcome =
  /** Opened or activated without injecting: nothing to inject, already running, or a fallback. */
  | "plain"
  /** Started with the requested environment. */
  | "injected";

function readSystemProxy(): SystemProxy {
  // A local SCDynamicStore query, sub-millisecond. Deliberately not cached:
  // toggling a proxy is routine, and a stale value would produce a bug that is
  // near-impossible to reason about from the symptom.
  const raw = run(BIN.scutil, ["--proxy"], 2000);
  return raw ? parseScutilProxy(raw) : {};
}

function isRunning(bundleId: string): boolean {
  // Prints an `ASN:…` per match, nothing when not running. `find`, not
  // `info -app`: that one prints nothing as soon as two processes share the
  // bundle id, as Docker's do.
  // (`pgrep -f` is not an option: BSD pgrep doesn't honour a `^` anchor, and
  // unanchored it matches our own command line.)
  const out = run(BIN.lsappinfo, ["find", `bundleid=${bundleId}`], 2000);
  return out !== null && out.includes("ASN:");
}

/**
 * The variables to inject, or null when there is nothing to inject.
 *
 * Returning null for the empty case matters: injecting a blank or placeholder
 * proxy is worse than injecting nothing, because the app would then believe a
 * proxy exists and fail every request through it.
 */
function overrideEnv(override: LaunchOverride | undefined): Record<string, string> | null {
  if (!override) return null;

  const env: Record<string, string> = {};
  if (override.injectSystemProxy) Object.assign(env, proxyEnv(readSystemProxy()));
  Object.assign(env, override.env ?? {}); // explicit values win over the proxy

  return Object.keys(env).length > 0 ? env : null;
}

export async function launchApp(app: AppEntry, override?: LaunchOverride): Promise<LaunchOutcome> {
  const env = overrideEnv(override);

  // `--env` can't reach a running app, so just activate it. It usually has the
  // environment already, from when it was opened here.
  if (!env || isRunning(app.bundleId)) {
    await open(app.path);
    return "plain";
  }

  const args = Object.entries(env).flatMap(([key, value]) => ["--env", `${key}=${value}`]);
  if ((await runAsync(BIN.open, [...args, app.path])) === null) {
    // Worst case is launching without the environment, never failing to launch.
    await open(app.path);
    return "plain";
  }
  return "injected";
}
