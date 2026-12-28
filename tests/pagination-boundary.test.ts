import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import path from "node:path";
import ts from "typescript";

const root = path.resolve(import.meta.dir, "..");
const config = ts.readConfigFile(path.join(root, "tsconfig.json"), ts.sys.readFile);
const { options } = ts.convertCompilerOptionsFromJson(config.config.compilerOptions, root);

const layers = ["document-content", "pagination-engine", "document-engine/layout"];
const hostModules = ["editor", "hooks", "workspaces", "components", "pages", "document-export"];

function forbidden(layer: string, file: string) {
  const [folder, name] = path.relative(root, file).split(path.sep);
  if (folder === "electron") return true;
  if (folder !== "src") return false;
  if (name === "document-engine") return layer !== "document-engine/layout";
  if (name === "pagination-engine") return layer === "document-content";
  return hostModules.includes(name);
}

// Follow local re-exports and type imports as well as direct dependencies.
for (const layer of layers) {
  test(`${layer} can load without the active editor or desktop adapters`, () => {
    const sources = new Bun.Glob("**/*.{ts,tsx}").scanSync({
      cwd: path.join(root, "src", layer),
      absolute: true,
    });
    const files = new Set(sources);
    expect(files.size).toBeGreaterThan(0);
    const violations: string[] = [];
    for (const file of files) {
      const imports = ts.preProcessFile(readFileSync(file, "utf8"), true, true);
      for (const { fileName: id } of imports.importedFiles) {
        const edge = `${path.relative(root, file)} imports ${id}`;
        if (/^(electron|react|react-dom|dexie)(\/|$)/.test(id)) {
          violations.push(edge);
          continue;
        }
        if (!/^(\.|@\/|@main\/)/.test(id) || id.endsWith(".css")) continue;
        const target = ts.resolveModuleName(id, file, options, ts.sys).resolvedModule;
        if (!target || forbidden(layer, target.resolvedFileName)) {
          violations.push(edge);
        } else if (/\.tsx?$/.test(target.resolvedFileName)) {
          files.add(target.resolvedFileName);
        }
      }
    }
    expect(violations).toEqual([]);
  });
}
