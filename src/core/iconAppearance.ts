export const DEFAULT_ICON_APPEARANCE = "RegularLight";

/**
 * The icon appearance chosen in System Settings, from the output of
 * `defaults read -g`: Regular, Clear or Tinted, each Light, Dark or Automatic,
 * and unset for the default. Automatic is resolved to what it means right now.
 */
export function parseIconAppearance(globalDefaults: string): string {
  const read = (key: string) => globalDefaults.match(new RegExp(`^\\s*${key} = "?(.*?)"?;$`, "m"))?.[1];

  const interfaceStyle = read("AppleInterfaceStyle") === "Dark" ? "Dark" : "Light";
  const theme = (read("AppleIconAppearanceTheme") ?? DEFAULT_ICON_APPEARANCE).replace("Automatic", interfaceStyle);
  if (!theme.startsWith("Tinted")) return theme;

  return [theme, read("AppleIconAppearanceTintColor"), read("AppleIconAppearanceCustomTintColor")].join(" ");
}
