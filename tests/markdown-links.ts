import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

export function brokenMarkdownLinks(root: string, pages: string[]) {
  const broken: string[] = [];
  const read = (file: string) => readFileSync(file, "utf8").replace(/```[\s\S]*?```/g, "");
  for (const page of pages) {
    const file = resolve(root, page);
    for (const [, href] of read(file).matchAll(/\]\(([^)\s]+)\)/g)) {
      if (/^[a-z]+:/i.test(href)) continue;
      const [relative, fragment] = decodeURIComponent(href).split("#");
      const target = relative ? resolve(dirname(file), relative) : file;
      if (!existsSync(target)) {
        broken.push(`${page} → ${href}`);
      } else if (fragment && target.endsWith(".md")) {
        const headings = Array.from(read(target).matchAll(/^#+ (.*)$/gm), ([, title]) =>
          title.toLowerCase().replace(/[^\p{L}\p{N}_ -]/gu, "").trim().replaceAll(" ", "-"));
        if (!headings.includes(fragment)) broken.push(`${page} → ${href}`);
      }
    }
  }
  return broken;
}
