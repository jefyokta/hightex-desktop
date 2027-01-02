import { expect, test } from "bun:test";
import { resolve } from "node:path";
import { brokenMarkdownLinks } from "./markdown-links";

test("guide links resolve to existing files and headings after terminology edits", () => {
  const docs = resolve(import.meta.dir, "../docs");
  const pages = [
    "../README.md", "../README.id.md", "readme.md", "contributors/htx-writing.md",
    "contributors/hxc/index.md", "contributors/index.md",
  ];
  expect(brokenMarkdownLinks(docs, pages)).toEqual([]);
});
