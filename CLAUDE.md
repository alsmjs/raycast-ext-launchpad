# CLAUDE.md

A Raycast extension that brings back Launchpad, which macOS 26 Tahoe removed: installed apps in a grid, in the folders the user arranged, opened from Raycast with the keyword `launchpad`. What it protects is muscle memory. Apps stay where the user put them, and opening one is fast.

## How to read this file

- **Product behaviour** is what the user wants. It holds through any rewrite; changing it is the user's call.
- **How it works today** is one way to get there, picked by earlier models for the reasons given. If you see a better one, propose it. The user wants to agree before it is built.
- **Facts** cost time to find out and were true when seen. Measure again if one gets in the way: "Raycast's localized names are mostly wrong" was true in September 2026, wasn't by 2.18.1, and kept a whole `mdls` layer alive for nothing.
- **Raycast's limits** are open questions, in [docs/BACKLOG.md](./docs/BACKLOG.md). Read it before new work or an API upgrade.

## Product behaviour

`src/core` tests pin the ordering, the uninstall rule and what search covers. The rest shows only in Raycast, so each entry says what "still works" looks like where that isn't obvious.

### Speed and certainty

- **Open → enter a folder → launch is the hot path.** The grid paints from cache before anything is asked of the system. In `launchpad.log`, `grid` was 30–50 ms in December 2026.
- **What the user does shows at once, and exactly.** Move an app in or out of a folder's first nine and the folder's 3×3 icon is right in the same frame. An icon that catches up a beat later is a bug.
- A rare hitch while a cache rebuilds is fine. Frequent small ones are not.

### Layout

- Into a folder: at the **end**. Out of a folder, folder deleted, unhidden, newly installed: at the **front** of the top level, where it is easy to spot.
- Folders come before apps; a new folder goes last. `⌥⇧←/→` moves one slot.
- 8 columns, with no setting, even if Raycast allows more one day. Names too long for a cell are cut off (the user's choice, 2026-12-31, over a second line).
- Names are centred under their icons, like the Apps view in macOS.
- One cell per bundle id, however many copies are on disk.
- **The layout survives a bad answer from Raycast.** An app counts as uninstalled only when it is missing from Raycast's list *and* from disk, hidden apps included.
- Hidden apps come back all at once, through Unhide All. Hiding is for clutter one rarely revisits, so there is no screen to browse it.
- Multi-Move is a mode of its own, and selects within one bucket: the top level or one folder.

### Search

It should feel like Raycast's own search, limited to apps (decided 2026-12-31). The user opens everyday apps from the grid and types for the rare ones.

- Search is global, also when it starts inside a folder: typing lists apps only, from the top level, folders and the hidden list. Folders don't appear, so a folder's name doesn't drag in its contents. Clearing the text brings the layout back.
- The best match is selected from the first letter on, so typing and Enter opens it.
- Names show in the system language and are found by Chinese, pinyin or English.
- Multi-Move has no search: with text in the search bar the grid is empty. Clearing it brings the selection back.

### Messages

Added from use, 2026-12-23.

- A toast is there to reassure: the thing you asked for is done. It is too small to carry a diagnosis, so it stays short and nothing is looked up just to word it. Warnings about proxy injection (app already running, no system proxy, PAC script) and a Quit & Relaunch button were built, used, and removed.
- Ask first only before something that can't be undone: deleting a folder with apps in it, Unhide All.
- A failure the user didn't cause and that retries by itself goes to the log.

### Proxy injection

Some apps ignore the macOS proxy and read only environment variables. Discord's updater is why this exists: behind a blocked network it hangs at the splash screen. `⌘⇧P` turns injection on for one app, which then starts with `HTTPS_PROXY`, `HTTP_PROXY` and `NO_PROXY` taken from the system settings at that moment.

- `NO_PROXY` stays (the user's decision, 2026-12-23): without it `localhost` went through Surge to a remote node and answered 503.
- There is no form for custom variables. `LaunchOverride.env` works if set, but the proxy was the only real need.

### Shortcuts

`⌘R` rename folder, `⌘⇧R` rescan, `⌘⇧P` proxy, `⌃X` delete folder, `⌘N` new folder. Raycast suggests `⌘R` for refresh; rename had it first and is used far more.

## Commands

```bash
npm run dev      # build, install into Raycast, hot-reload; Raycast must be running
npm run build    # compile and validate only
npm run lint     # ESLint + Prettier; fix-lint applies fixes
npm test         # vitest, src/core only
```

Stop `npm run dev` after `built extension successfully` and the extension stays installed.

## How it works today

```
src/
  launchpad.tsx     entry; starts the load at module scope, before React renders
  store.ts          the one copy of the state, outside React
  core/             pure logic: no Raycast, React or fs, so it runs under vitest
    types, mutations, sync, search, migrate, centreTitle
    dbRows          Launchpad DB rows → layout
    proxy           `scutil --proxy` output → variables
    iconCache, composite, id
  services/         side effects, one external dependency per file
    applications    Raycast's app list
    launcher        open / open --env / lsappinfo
    appIcon, folderIcon    PNGs cached in the support directory
    launchpadDb, storage, log, proc
  ui/               grids read the store; cells take props
```

**Store.** Raycast's `push()` keeps the element it was given, so a pushed screen never sees new props, and a Context provider can't reach it. `FolderGrid` once kept its own copy of the config, and its next edit undid whatever a sync had added. With an external store every screen reads the same state. `mutate` takes an updater, so writing back an old snapshot can't be expressed, and skips render and save when the updater returns the same object. That is why every function in `mutations.ts` returns its input on a no-op.

**App list.** `getApplications()` is the only source for which apps exist and what they are called. Every open paints the saved layout, then asks for the list and merges it (`mergeInstalled`). `⌘⇧R` does the same on demand and fills in missing icons; it doesn't make Raycast re-index. Until 2026-12-31 the extension watched the app directories itself to avoid asking, which disagreed with Raycast's list and could miss an app for a day.

**Search.** `ui/search.tsx`, shared by both grids. While there is text it renders `searchEntries(config)` flat and leaves matching and ranking to Raycast. Results have no move left/right, since the order isn't on screen. Hidden apps offer only Open and the proxy toggle.

**App icons.** `{ fileIcon }` is blurry in a grid cell, so each icon is drawn at 256 px and cached. It comes from macOS (`NSWorkspace.iconForFile`, through one `osascript` per batch), so it matches the Dock. The key is the system's icon appearance + path + `Info.plist` mtime: a lookup is one `stat`, and an update redraws by itself. All 105 take 1–2 s from cold, once; a folder's nine about 0.15 s.

**Icon appearance** (default, dark, clear, tinted) is read after the grid is up, on every open and on `⌘⇧R`. If it changed, the old set stays on screen until the new one is drawn, then apps and folders switch together. The last appearance is saved so the first paint finds its icons without asking the system. Only one set is kept (agreed 2026-12-31): tints come in any colour, so sets would pile up. If the user starts using Automatic, which redraws at every light/dark switch, keeping two is worth another look.

**Folder icons.** Composites are drawn from the app-icon cache. First paint only looks them up; a config change builds synchronously, because the icon has to be right in that frame (19–36 ms). Missing ones are built once per session at startup, not later, so cells don't repaint under the user. The map is replaced, never merged, so an emptied folder loses its icon.

**Tile and inset.** Raycast puts a rounded tile behind every cell and the selection ring on its edge; neither can be turned off or moved. Cropping the icons to cover the tile was tried on 2026-12-31: the icons came out big and crowded, and the user turned it down. With `Grid.Inset.Zero`, app icons bring their own margin and composites get theirs from `PAD`. Change one and the other has to follow, with a new `ICON_CACHE_VERSION`.

**Titles** are centred with leading spaces (`centreTitle.ts`), to within a pixel in the layout. Search results may only use U+205F, which Raycast drops before matching: with it, 2001 inputs gave the same results in the same order, while other spaces reorder them. It is 3.8 px wide and the only blank character of its kind in WebKit, so results lean up to that much to the left (left rather than right is the user's choice).

**Free to change.** These work but aren't product behaviour: the `🌐` title prefix (the user needs to see which apps are injected, in whatever form), injecting nothing for a SOCKS-only or PAC setup, and a reinstalled app landing at the front instead of in its old folder.

**First run** imports the layout from the system's Launchpad DB, or lists everything flat if that fails. An error saves nothing, so the next open tries the import again.

**Saved data** is one `LaunchpadConfig` in LocalStorage, keyed by bundle id; `migrateConfig` upgrades old shapes. `launchOverrides` sits beside the apps rather than on them, so a proxy setting outlives an uninstall.

## Facts

### Raycast (2.18.1 unless noted)

- `getApplications()` answers from Raycast's index in 1–3 ms and covers `/Applications`, `~/Applications`, `/System/Applications` and some of `CoreServices`, not `~/Library`. On 2026-12-31 its `localizedName` matched Finder's for 104 of 105 apps. It returns `[]` when the index fails.
- The grid's built-in filtering turns Chinese into pinyin before matching titles, subtitles and keywords. Seen in Raycast's code, not documented; if pinyin stops working, look here. It reads 音乐 as `yinle`.
- Matching is fuzzy, with the same scoring as root search: `mima` also finds 系统信息, through Syste**m** **I**nfor**ma**tion. Raycast's Root Search Sensitivity setting applies to this grid too.
- **Don't pass `selectedItemId` to a grid that can be searched.** Raycast then keeps the pinned item selected instead of the best match, and when nothing matches it holds back every `⌘` shortcut (`⌘A`, `⌘K`) until the pinned item returns. It isn't needed: the cursor follows a moved app by itself.
- Passing `onSearchTextChange` turns built-in filtering off unless `filtering` is set.
- Keep `@raycast/api` at the app's version. An older package can compile cleanly and still not work. After a Raycast update breaks something, match versions before touching the source.
- The extension process has no `/usr/sbin` on its PATH. `scutil` by bare name failed silently and looked like "no proxy configured", hence the absolute paths in `BIN`. `run` logs the tool and error code, never arguments, which can hold user values.
- There is no global `crypto`; import it.
- Each launch gets a fresh module instance, so module-level state lasts one session.
- With a Store extension installed, dev extensions miss the prewarmed workers and start slower. Settings → Developer → "Use Node production environment" fixes that, and also silences `console` and makes `isDevelopment` false.
- `⌘P`, `⌘K`, `⌘A`, `⌘W`, `⌘Q`, `⌘,`, bare arrows and `escape` are taken. `⌘↵` goes to the second action in a panel, so a harmless one sits there.
- An image is loaded once per path. Overwriting a file that is on screen changes nothing, so a new icon needs a new name.

### macOS

- `open()` gives an app launchd's environment. `open --env` adds variables and the app still belongs to launchd. For an app that is already running it does nothing, and still exits 0.
- An app's `.icns` isn't always its icon. Books ships an empty one, and Phone, Clock and Dictionary an older design; the real one is in `Assets.car`, which only macOS renders. Reading the `.icns` was how icons worked until 2026-12-31.
- `iconForFile` follows the icon appearance chosen in System Settings. `defaults read -g` has it as `AppleIconAppearanceTheme`: Regular, Clear or Tinted + Light, Dark or Automatic, unset for the default. It is separate from the interface being dark.
- `lsappinfo find bundleid=…` tells whether an app runs. `lsappinfo info -app` prints nothing when several processes share the id (Docker). BSD `pgrep -f` ignores `^` and matches our own command line.
- reqwest accepts no wildcard in `NO_PROXY` but a lone `*`, so `*.local` is passed on as `.local`. A blank proxy variable is worse than none: the app believes in it and fails.
- The Launchpad DB is at `/private$(getconf DARWIN_USER_DIR)com.apple.dock.launchpad/db/db`; the schema is in `launchpadDb.ts`. Apps outside folders sit in Launchpad's own `Default` group or on a page with no group (31 of 77 here), and an early version lost all of them.

### Log

`~/Library/Application Support/com.raycast.macos/extensions/launchpad/launchpad.log`. One `launch:` line per open, in ms since our code started: `config` read, `list` handed to React, `sync` done, `grid` laid out. Icons are drawn after `grid` and nothing reports when. Time before our code starts is only in Raycast's own log, `~/Library/Logs/com.raycast.macos/raycast-x-*.log`.

## Testing

`npm test` covers `src/core`. `services` and `ui` need Raycast, so a green run says nothing about them: install with `npm run dev` and try the behaviour above by hand.
