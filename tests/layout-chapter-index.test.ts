import { expect, test } from "bun:test";
import { LayoutChapterIndex } from "../src/utils/content-assets";

test("layout reuses unchanged chapter assets but detects text, citation, image and membership changes", () => {
  const chapter = (id: string, key: string): HighTexChapter => ({
    id,
    content: [
      { type: "image", attrs: { src: key } },
      { type: "cite", attrs: { cite: key } },
    ],
  });
  const index = new LayoutChapterIndex();
  const read = (current: string, other: HighTexChapter) =>
    index.read([chapter("doc.1", current), other], "doc.1");
  const before = read("a", chapter("doc.2", "b"));
  const local = read("c", chapter("doc.2", "b"));
  expect(before.chapters[1]).toEqual(local.chapters[1]);
  expect([...local.images]).toEqual(["c", "b"]);
  expect([...local.references]).toEqual(["c", "b"]);
  const text = chapter("doc.2", "b");
  text.content.push({ type: "paragraph" });
  expect(read("c", text).chapters[1]).not.toEqual(local.chapters[1]);
  const external = read("c", chapter("doc.2", "d"));
  expect([...external.images]).toEqual(["c", "d"]);
  expect([...external.references]).toEqual(["c", "d"]);
  expect(index.read([], "doc.1").images.size).toBe(0);
  expect(read("c", chapter("doc.2", "d")).chapters[1]).not.toEqual(external.chapters[1]);
});
