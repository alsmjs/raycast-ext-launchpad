import { Grid } from "@raycast/api";
import { useState } from "react";
import { searchEntries } from "../core/search";
import { LaunchpadConfig } from "../core/types";
import { AppItem } from "./AppItem";
import { Mode } from "./mode";

/**
 * Search covers every app, whichever screen it starts from. In Multi-Move it only
 * narrows down what is on screen, since a selection belongs to one bucket.
 */
export function useAppSearch(mode: Mode) {
  const [hasText, setHasText] = useState(false);
  return {
    isSearching: hasText && mode === "app",
    searchProps: {
      // Listening turns Raycast's own filtering off unless it is asked for.
      filtering: true,
      onSearchTextChange: (text: string) => setHasText(text.trim() !== ""),
    },
  };
}

/** Every app, for Raycast to match and rank: nothing here depends on what was typed. */
export function SearchResults({ config, appIcons }: { config: LaunchpadConfig; appIcons: Record<string, string> }) {
  return (
    // Titled like the layout's sections. When these replace the layout, Raycast
    // keeps the cursor's row, and the heading makes that row the first result.
    <Grid.Section title="Results">
      {searchEntries(config).map(({ app, scope }) => (
        <AppItem
          key={app.bundleId}
          app={app}
          iconPath={appIcons[app.path]}
          scope={scope}
          config={config}
          isSearchResult
        />
      ))}
    </Grid.Section>
  );
}
