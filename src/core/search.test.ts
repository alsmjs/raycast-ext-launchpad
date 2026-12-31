import { describe, expect, it } from "vitest";
import { searchEntries } from "./search";
import { AppEntry, emptyConfig } from "./types";

const entry = (id: string): AppEntry => ({ bundleId: id, name: id, path: `/Applications/${id}.app` });

describe("searchEntries", () => {
  it("finds apps at the top level, inside folders and hidden, with hidden ones last", () => {
    const entries = searchEntries({
      ...emptyConfig(),
      folders: [{ id: "f1", name: "Code", apps: [entry("a"), entry("b")] }],
      uncategorized: [entry("x")],
      hidden: [entry("h")],
    });
    expect(entries.map((e) => [e.app.bundleId, e.scope])).toEqual([
      ["x", { kind: "uncategorized" }],
      ["a", { kind: "folder", folderId: "f1" }],
      ["b", { kind: "folder", folderId: "f1" }],
      ["h", null],
    ]);
  });
});
