import { describe, expect, it } from "vitest";
import { centreTitle, titleWidth } from "./centreTitle";

const CELL = 82.75;
const TITLES = ["微信", "计算器", "Mail", "系统设置", "App Store", "9 apps", "🌐 Discord"];
/** How far left of the middle the title sits. */
const leftOfCentre = (centred: string, title: string, space = CELL) =>
  space / 2 - (titleWidth(centred) - titleWidth(title) / 2);

describe("centreTitle", () => {
  it("puts a title in the middle of the cell, to within a pixel", () => {
    for (const title of TITLES) {
      expect(centreTitle(title).endsWith(title)).toBe(true);
      expect(Math.abs(leftOfCentre(centreTitle(title), title))).toBeLessThan(1);
    }
  });

  it("leaves a title alone when it fills the cell", () => {
    expect(centreTitle("QuickTime Player")).toBe("QuickTime Player");
  });

  it("centres in what is left when something sits beside the title", () => {
    expect(Math.abs(leftOfCentre(centreTitle("微信", { beside: 22 }), "微信", CELL - 22))).toBeLessThan(1);
  });

  // Raycast romanises titles before matching and drops exactly this space. Any
  // other one changes the order of search results.
  it("pads search results with nothing but U+205F, leaning left", () => {
    for (const title of TITLES) {
      const centred = centreTitle(title, { searched: true });
      expect(centred.replace(/^\u205f+/, "")).toBe(title);
      expect(leftOfCentre(centred, title)).toBeGreaterThanOrEqual(0);
      expect(leftOfCentre(centred, title)).toBeLessThan(3.8);
    }
  });
});
