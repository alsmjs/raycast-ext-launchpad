import { describe, expect, it } from "vitest";
import { parseIconAppearance } from "./iconAppearance";

describe("parseIconAppearance", () => {
  const defaults = (...lines: string[]) =>
    `{\n    AppleLanguages =     (\n        "zh-Hans-CN"\n    );\n${lines.map((l) => `    ${l};\n`).join("")}}\n`;
  const tint = [
    'AppleIconAppearanceCustomTintColor = "0.475000 1.000000 0.978257 0.940000"',
    "AppleIconAppearanceTintColor = Other",
  ];

  // The interface being dark says nothing about the icons, and a tint left over
  // from an earlier choice doesn't count while the icons aren't tinted.
  it("is the default when no theme is set, whatever else is", () => {
    expect(parseIconAppearance(defaults(...tint, "AppleInterfaceStyle = Dark"))).toBe("RegularLight");
  });

  it("resolves Automatic to the current interface style", () => {
    expect(
      parseIconAppearance(defaults("AppleIconAppearanceTheme = ClearAutomatic", "AppleInterfaceStyle = Dark")),
    ).toBe("ClearDark");
    expect(parseIconAppearance(defaults("AppleIconAppearanceTheme = ClearAutomatic"))).toBe("ClearLight");
  });

  it("includes the colour once the icons are tinted", () => {
    expect(parseIconAppearance(defaults(...tint, "AppleIconAppearanceTheme = TintedDark"))).toBe(
      "TintedDark Other 0.475000 1.000000 0.978257 0.940000",
    );
  });
});
