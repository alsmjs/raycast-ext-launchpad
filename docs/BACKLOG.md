# Backlog

What Raycast doesn't allow yet, and thin spots in verification. Read this when
picking up new work or upgrading `@raycast/api`. What the extension does, and the
things it leaves out by choice, are in `CLAUDE.md`.

Last reviewed: 2026-12-31.

## Raycast's limits, as of 2.18.1

Open questions, not decisions. Look again after an upgrade. A workaround is
welcome if it stays within the official API; agree on it with the user first.

- **No drag-and-drop.** Neither `Grid` nor `Grid.Item` has a prop for it, so an app
  moves one slot at a time. Untried idea: pick an app up with one action, move the
  cursor, drop it with another. `onSelectionChange` already reports the cursor.
- **Titles can't be centred or wrapped.** Worked around by drawing the name into the
  picture (Cards in `CLAUDE.md`). If Raycast adds it, real titles would be simpler.
- **The tile behind a cell can't be hidden**, nor the selection ring moved onto the
  icon. The user would like both, as in the Apps view in macOS, but only together: a
  ring around an invisible tile looks odd. Covering the tile with bigger icons was
  tried and turned down.
- **Raycast's own search can't be called from an extension.** Usage ranking and the
  aliases set in Raycast aren't exposed either, so search here ranks by name only.
  Counting opens ourselves would mean replacing the built-in filtering, which runs
  inside Raycast and is instant.

## Put off

- **Faster folder changes.** Redrawing a folder's card takes about 0.12 s, against
  0.02–0.04 s before the name was in the picture. The user finds it acceptable for
  now. Nearly all of it is `osascript` starting up, so the gain is in not starting
  it: draw in Node, or keep one process alive.

## Seen, not explained

- **A thin white line along the bottom edge of a card** (2026-12-31, once, on the card
  next to the selected one). It isn't in the picture: none of the cached ones has a
  pixel on its edge. It looks like a leftover of the selection ring, since a 3:4 cell
  is 110.33 px high, but a test page in WebKit with Raycast's styles never showed it.

## Unverified paths

Not known to be broken — just never exercised, so treat with suspicion if
something looks wrong nearby.

- **The load-error screen and its Try Again action.** Only reachable when a
  first run can't read the installed apps (`getApplications()` throwing or
  returning nothing, or LocalStorage throwing), which didn't happen during
  development. It renders in a simulation with a stubbed Raycast API, never yet
  in Raycast itself.
- **A partial list from Raycast.** `mergeInstalled` keeps apps that are missing from
  the list but still on disk. The tests cover it; Raycast has never been seen
  returning such a list.
- **First-run import, live in the extension.** `services/launchpadDb.ts` →
  `core/dbRows.ts` has run via unit tests and, outside Raycast, against the dev
  machine's real Launchpad DB (77 apps, 5 folders in the right order).
  Exercising it for real means clearing the extension's LocalStorage, which
  would discard the maintainer's own layout. Left for whoever forks the
  extension and gets a genuine first run.

  The bug it fixes is worth knowing about: Launchpad parks unfoldered apps in
  its own `Default` group or on a group-less page (31 of 77 apps on the dev
  machine), and an earlier version treated "appeared in the DB" as "placed",
  dropping every one of them. `core/dbRows.test.ts` pins it.

## Known gaps in coverage

- `src/services` and `src/ui` have no automated tests, by design: they are the
  side-effect and rendering boundaries, and Raycast's runtime isn't available
  under vitest. The consequence is that whole classes of failure only surface in
  actual use — the `scutil` ENOENT bug is the worked example. Where a type can
  close the hole instead, prefer that (see `BinPath` in `services/proc.ts`).

## Raycast Store

Not planned: the extension is shared through GitHub, and the README is written
for the user's friends. Submitting it again would need new screenshots in
`metadata/`; the old ones were out of date and are gone.
