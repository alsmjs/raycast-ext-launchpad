# Launchpad Changelog

## [Unreleased]

### Added

- **Per-app system proxy injection.** `⌘⇧P` on any app toggles `Enable / Disable System Proxy Injection`. The app is then launched via `open --env` with `HTTPS_PROXY` / `HTTP_PROXY` / `NO_PROXY` read fresh from `scutil --proxy`. This exists for apps that ignore the macOS system proxy and only read environment variables — Discord's updater (Rust reqwest) is the motivating case. Apps with injection enabled are marked with a `🌐` prefix.
- Environment variables only apply at process start: an app that is already running has to be restarted to pick them up.
- **Rescan Applications** (`⌘⇧R`) to force a full re-scan.
- Apps with localized names are now searchable by their English name too.

### Fixed

- **Works with the Raycast 2 desktop app.** The extension stopped working after the upgrade to Raycast 2; matching `@raycast/api` to the app (2.6.3) brought it back.
- **Sharp app icons on Raycast 2.** Raycast 2 renders the stock file icon too small for a grid cell, so every app looked blurry. App icons are now extracted from each bundle at 256 px and cached; the first launch builds them in about half a second.
- **One stale app could wipe out every Chinese name.** LaunchServices still lists apps that have been moved to the Trash or removed by a self-update, and `mdls` aborts the whole batch at the first missing path — so the entire grid fell back to English names. Missing apps are now skipped, and a partial `mdls` result is kept rather than discarded.
- **Startup failures no longer leave the grid loading forever.** A first run that can't read the installed apps shows the error with a **Try Again** action; a failed background check or **Rescan** reports itself instead of hanging.
- **First-run import dropped every app that wasn't inside a folder.** Apps in Launchpad's own `Default` group or on a page with no group (31 of 77 on the dev machine) ended up in neither a folder nor the top level.
- **A background sync could be silently reverted.** Editing inside a folder wrote back a config snapshot taken when the folder was opened, undoing anything the sync had picked up in the meantime.
- **Folder icons no longer go stale or keep a hole.** An app update now refreshes the icons of the folders it is in, and a composite with an icon that failed to convert is no longer cached.
- **An empty app list from Raycast is treated as a failure.** It used to save an empty layout on a first run, and could postpone the next scan by a day.
- **Proxy exceptions such as `*.local` now work in injected apps.** They are passed on as `.local`, the form Rust reqwest understands.
- **Running apps are recognised even when they consist of several processes.** Docker, for one, was taken for not running, so injection silently did nothing.
- Deleting a folder that has apps in it, and Unhide All, now ask first. Neither can be undone.
- Submitting an empty folder name shows an error instead of silently doing nothing.
- First-run import keeps Launchpad's folder order instead of sorting folders by name.
- Duplicate installs of the same app (a copy in `~/Downloads`, an Xcode beta) no longer produce duplicate grid entries.
- The cursor now stays on an app after moving it with `⌥⇧←` / `⌥⇧→`.

### Changed

- **Opening the extension no longer re-scans the system every time.** A fingerprint of the application directories decides whether a scan is needed; unchanged means no `getApplications()`, no `mdls`, no write.
- **Folder icons are cached in the extension's support directory** instead of the temp directory, so they survive reboots. Orphaned composites are swept on startup.
- **Moving an app in or out of a folder is faster.** Folder icons are drawn from the cached app icons instead of being extracted again: 19–36 ms, down from 166–228 ms.
- Moving the cursor no longer re-renders every cell, and a re-scan no longer blocks input while it reads app names.
- Grid items no longer use an inset. Raycast aligns a title to the cell edge while an inset pulls the icon inward, so the inset was showing up as the name sitting visibly left of its icon. Folder composites carry their own margin instead, keeping their previous proportions.
- Upgraded to `@raycast/api` 2.18.1.
- Rewritten around a single external store with a pure, unit-tested core (105 tests). ESLint and Prettier are now actually installed and enforced.

## [Initial Release] - {PR_MERGE_DATE}

- Browse and launch installed macOS apps in a grid view
- Organize apps into custom folders
- Multi-select mode for bulk moves
- Hide/unhide apps
- Localized app names (respects system language)
- Folder icons composed from contained app icons
- First-run import from macOS Launchpad database
