import { environment } from "@raycast/api";
import { appendFileSync, statSync, unlinkSync } from "fs";
import { join } from "path";

/**
 * A log file of our own, `launchpad.log` in the support directory.
 *
 * Not `console` alone: Raycast discards console output, and reports
 * `isDevelopment: false`, once "Use Node production environment" is on. Local
 * time with milliseconds, so lines can be matched against Raycast's own log in
 * `~/Library/Logs/com.raycast.macos`.
 */
const MAX_BYTES = 256 * 1024;

const logPath = () => join(environment.supportPath, "launchpad.log");

export function log(message: string): void {
  console.log(`[launchpad] ${message}`);
  const now = new Date();
  const time = `${now.toLocaleString("sv-SE")}.${String(now.getMilliseconds()).padStart(3, "0")}`;
  try {
    appendFileSync(logPath(), `${time} ${message}\n`);
  } catch {
    /* logging must never break the grid */
  }
}

/** Start over once the file is big. Called with the other startup sweeps. */
export function pruneLog(): void {
  try {
    if (statSync(logPath()).size > MAX_BYTES) unlinkSync(logPath());
  } catch {
    /* no log yet */
  }
}

// ── Launch timeline ────────────────────────────────────────────────────────

const startedAt = Date.now();
const marks: string[] = [];
let launchLogged = false;

/** Note how far into the launch we are. Kept in memory until `logLaunch`. */
export function markLaunch(label: string): void {
  if (!launchLogged) marks.push(`${label}=${Date.now() - startedAt}ms`);
}

/**
 * Write the timeline, once per launch, when Raycast reports the grid's first
 * selection. That happens as it lays the grid out, before any icon is drawn, and
 * is the last thing an extension can observe: a slow launch with an early `grid`
 * was slow drawing icons.
 */
export function logLaunch(): void {
  if (launchLogged) return;
  markLaunch("grid");
  launchLogged = true;
  log(`launch: ${marks.join(" ")}`);
}
