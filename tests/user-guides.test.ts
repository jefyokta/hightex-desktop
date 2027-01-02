import { expect, test } from "bun:test";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { brokenMarkdownLinks } from "./markdown-links";
import { homedir } from "node:os";
import { guideDestination, isApplicationRoute } from "../shared/application-navigation";
import { workspacePages } from "../src/components/dashboard/navigation";

const root = process.env.HIGHTEX_DOCS_ROOT ?? join(homedir(), "Developments/hightex-docs");
const guideTest = test.skipIf(!process.env.HIGHTEX_DOCS_ROOT && !existsSync(root));
const files = existsSync(root) ? readdirSync(root, { recursive: true })
  .filter(file => /^\d+-/.test(file) && file.endsWith(".md")) : [];

guideTest("the guide index covers every article with unique slugs and reading order", () => {
  const index = readFileSync(join(root, "README.md"), "utf8");
  const slugs = new Set<string>();
  const positions = new Set<string>();
  expect(files.length).toBeGreaterThan(0);
  for (const file of files) {
    const slug = basename(file, ".md");
    expect(slugs.has(slug), file).toBeFalse();
    slugs.add(slug);
    expect(index).toContain("](./" + file.replaceAll("\\", "/") + ")");
    const article = readFileSync(join(root, file), "utf8");
    const order = article.match(/^# [^\n]+\r?\n<!-- order: (\d{1,3}) -->/);
    expect(order, file).toBeTruthy();
    const position = dirname(file) + "/" + Number(order![1]);
    expect(positions.has(position), file).toBeFalse();
    positions.add(position);
  }
});

guideTest("each article has a short introduction and opens a real Desktop menu", () => {
  for (const file of files) {
    const [, lead, action] = readFileSync(join(root, file), "utf8").split(/\r?\n\r?\n/);
    expect(lead, file).toMatch(/^[^\r\n]{1,160}$/);
    const link = action.match(/^\[Buka .+ di HighTex Desktop\]\((hightex:\/\/open\/[^)]+)\)$/);
    expect(link, file).toBeTruthy();
    const route = guideDestination(new URL(link![1]));
    expect(isApplicationRoute(route), file).toBeTrue();
    expect(workspacePages.some(page => page.path === route), file).toBeTrue();
  }
});

guideTest("local links, headings and images in user guides resolve on disk", () => {
  expect(brokenMarkdownLinks(root, [...files, "README.md"])).toEqual([]);
});

test("guide links cannot select a file, issue commands or supply extra parameters", () => {
  for (const url of [
    "https://open/settings", "hightex://cli/settings", "hightex://user@open/profile",
    "hightex://open/dashboard/projects/local?localDocumentId=doc",
    "hightex://open/profile#section", "hightex://open/dashboard/submissions/a/87?panel=revisions",
    "hightex://open/document/abc", "hightex://open//host",
  ]) expect(guideDestination(new URL(url)), url).toBeUndefined();
});
