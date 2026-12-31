import { describe, expect, it } from "vitest";
import { appIconKey, folderIconKey, iconSourcePaths, MAX_ICON_CELLS, parseIconAppearance } from "./iconCache";

const paths = (n: number) => Array.from({ length: n }, (_, i) => `/Applications/App${i}.app`);

describe("iconSourcePaths", () => {
  it("keeps at most nine apps — the composite is a 3×3 grid", () => {
    expect(iconSourcePaths(paths(20))).toHaveLength(MAX_ICON_CELLS);
    expect(iconSourcePaths(paths(4))).toHaveLength(4);
  });
});

describe("folderIconKey", () => {
  it("is stable for the same folder and the same order", () => {
    expect(folderIconKey("f1", paths(3))).toBe(folderIconKey("f1", paths(3)));
  });

  // Position-sensitive on purpose: the composite draws these apps in this
  // arrangement, so a reorder has to invalidate it.
  it("changes when the top nine are reordered", () => {
    const [a, b, c] = paths(3);
    expect(folderIconKey("f1", [a, b, c])).not.toBe(folderIconKey("f1", [b, a, c]));
  });

  it("changes when the folder changes, even with identical apps", () => {
    expect(folderIconKey("f1", paths(3))).not.toBe(folderIconKey("f2", paths(3)));
  });

  it("changes when an app in it is updated", () => {
    const key = (mtime: number) => folderIconKey("f1", [appIconKey("/Applications/A.app", mtime, "RegularLight")]);
    expect(key(1000)).not.toBe(key(2000));
  });

  it("ignores apps beyond the ninth", () => {
    expect(folderIconKey("f1", paths(9))).toBe(folderIconKey("f1", [...paths(9), "/Applications/Extra.app"]));
  });
});

describe("appIconKey", () => {
  const path = "/Applications/Discord.app";
  const key = appIconKey(path, 1000, "RegularLight");

  it("is stable for the same bundle, Info.plist and appearance", () => {
    expect(appIconKey(path, 1000, "RegularLight")).toBe(key);
  });

  // An app update rewrites Info.plist, so a changed icon gets a new key and is
  // redrawn rather than served stale.
  it("changes when the app is updated", () => {
    expect(appIconKey(path, 2000, "RegularLight")).not.toBe(key);
  });

  it("changes with the system's icon appearance", () => {
    expect(appIconKey(path, 1000, "RegularDark")).not.toBe(key);
  });

  it("differs between apps", () => {
    expect(appIconKey("/Applications/Safari.app", 1000, "RegularLight")).not.toBe(key);
  });
});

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
