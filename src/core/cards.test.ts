import { describe, expect, it } from "vitest";
import { cardKey, cardsFor, changedCards, HIDDEN_CARD_ID } from "./cards";
import { hideApps, moveApps, reorderApp, toggleSystemProxyInjection } from "./mutations";
import { AppEntry, emptyConfig, LaunchpadConfig } from "./types";

const entry = (id: string): AppEntry => ({ bundleId: id, name: id, path: `/Applications/${id}.app` });
const ids = (n: number, prefix: string) => Array.from({ length: n }, (_, i) => entry(`${prefix}${i}`));

const config: LaunchpadConfig = {
  ...emptyConfig(),
  folders: [
    { id: "big", name: "Big", apps: ids(11, "b") },
    { id: "one", name: "One", apps: ids(1, "o") },
  ],
  uncategorized: [entry("x"), entry("y")],
};
const card = (c: LaunchpadConfig, id: string) => cardsFor(c).find((x) => x.id === id);
const changed = (next: LaunchpadConfig) => changedCards(cardsFor(config), cardsFor(next)).map((c) => c.id);

describe("cardsFor", () => {
  it("draws the first nine apps of a folder, with its name and count", () => {
    expect(card(config, "big")).toMatchObject({ title: "Big", detail: "11 apps" });
    expect(card(config, "big")!.icons).toEqual(ids(9, "b").map((a) => a.path));
    expect(card(config, "one")!.detail).toBe("1 app");
  });

  it("marks apps with proxy injection", () => {
    expect(card(toggleSystemProxyInjection(config, "x"), "x")!.title).toBe("🌐 x");
  });

  it("covers hidden apps, which search shows, and the cell that counts them", () => {
    const next = hideApps(config, ["x"]);
    expect(card(config, HIDDEN_CARD_ID)).toBeUndefined();
    expect(card(next, HIDDEN_CARD_ID)!.title).toBe("1 hidden app");
    expect(card(next, "x")!.title).toBe("x");
  });
});

// These block the user's action while they are drawn, so nothing else may be in here.
describe("changedCards", () => {
  it("is only the folders an app moved between", () => {
    expect(changed(moveApps(config, ["b0"], { kind: "folder", folderId: "one" }))).toEqual(["big", "one"]);
    expect(changed(moveApps(config, ["x"], { kind: "folder", folderId: "one" }))).toEqual(["one"]);
  });

  it("is nothing for a reorder that no card shows", () => {
    expect(changed(reorderApp(config, { kind: "uncategorized" }, "x", 1))).toEqual([]);
    expect(changed(reorderApp(config, { kind: "folder", folderId: "big" }, "b9", 1))).toEqual([]);
    expect(changed(reorderApp(config, { kind: "folder", folderId: "big" }, "b0", 1))).toEqual(["big"]);
  });
});

describe("cardKey", () => {
  const big = card(config, "big")!;
  const key = cardKey(big, [1, 2], "RegularLight");

  it("changes with the name, the icons' order, an app update and the icon appearance", () => {
    expect(cardKey({ ...big }, [1, 2], "RegularLight")).toBe(key);
    expect(cardKey({ ...big, title: "Dev" }, [1, 2], "RegularLight")).not.toBe(key);
    expect(cardKey({ ...big, icons: [...big.icons].reverse() }, [1, 2], "RegularLight")).not.toBe(key);
    expect(cardKey(big, [1, 3], "RegularLight")).not.toBe(key);
    expect(cardKey(big, [1, 2], "RegularDark")).not.toBe(key);
  });
});
