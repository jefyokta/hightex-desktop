import { expect, test } from "bun:test";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { guideDestination, isApplicationRoute } from "../shared/application-navigation";
import { workspacePages } from "../src/components/dashboard/navigation";

const root = fileURLToPath(new URL("../docs/users/", import.meta.url));
const files = readdirSync(join(root, "id"), { recursive: true })
  .filter(file => file.endsWith(".md"))
  .map(file => join("id", file));

test("the guide index covers every article with unique slugs and reading order", () => {
  const index = readFileSync(join(root, "readme.md"), "utf8");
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

test("each article has a short introduction and opens a real Desktop menu", () => {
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

test("local links and images in user guides resolve on disk", () => {
  const missing: string[] = [];
  for (const file of [...files, "readme.md"]) {
    const markdown = readFileSync(join(root, file), "utf8").replace(/^```[^]*?^```/gm, "");
    for (const [, path] of markdown.matchAll(/\]\(([^)#\s]+)/g)) {
      if (/^[a-z]+:/i.test(path)) continue;
      if (!existsSync(resolve(root, dirname(file), decodeURIComponent(path)))) {
        missing.push(file + " -> " + path);
      }
    }
  }
  expect(missing).toEqual([]);
});

test("guide links cannot select a file, issue commands or supply extra parameters", () => {
  for (const url of [
    "https://open/settings", "hightex://cli/settings", "hightex://user@open/profile",
    "hightex://open/dashboard/projects/local?localDocumentId=doc",
    "hightex://open/profile#section", "hightex://open/dashboard/submissions/a/87?panel=revisions",
    "hightex://open/document/abc", "hightex://open//host",
  ]) expect(guideDestination(new URL(url)), url).toBeUndefined();
});
