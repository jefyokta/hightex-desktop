// Cross-checkout configuration check: no Vite startup, network or application build.
import assert from "node:assert/strict";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { createDevStackPlan } from "../../tooling/dev-stack.mjs";
import { loadSource } from "../helpers/load-source";

const desktop = path.resolve(import.meta.dir, "../.."),
  server = path.resolve(desktop, "../hightex");
const plan = createDevStackPlan({ desktop, server });
const plugin = () => ({});
const dependencies = {
  vite: { defineConfig: (value: unknown) => value },
  path,
  "node:path": path,
  "@vitejs/plugin-react": plugin,
  "@tailwindcss/vite": plugin,
  "laravel-vite-plugin": plugin,
  "vite-plugin-electron/simple": plugin,
  "./tooling/start-electron-dev": {},
};
type Config = {
  default: { server: { host: string; port: number; strictPort: boolean } };
};
for (const [directory, url] of [
  [desktop, plan.urls.desktop],
  [server, plan.urls.web],
]) {
  const config = loadSource<Config>(
    pathToFileURL(path.join(directory, "vite.config.ts")),
    dependencies,
    { __dirname: directory, process: { env: { NODE_ENV: "test" } } },
  ).default.server;
  assert.equal(config.host, new URL(url).hostname);
  assert.equal(config.port, Number(new URL(url).port));
  assert.equal(config.strictPort, true);
}
console.log(
  JSON.stringify(
    {
      ok: true,
      check: "dev-stack-config",
      assertions: 6,
      ports: plan.urls,
      scope:
        "Actual source configs with inert plugin dependencies; no Vite/application startup",
    },
    null,
    2,
  ),
);
