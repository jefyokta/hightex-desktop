// Shared browser view/server setup. workflowFixture continues owning DB/env/storage/PHP lifecycle.
import assert from "node:assert/strict";
import path from "node:path";
import { writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { createRequire } from "node:module";
import type { workflowFixture } from "./workflow-fixture";

export async function workflowWebFixture(
  host: Awaited<ReturnType<typeof workflowFixture>>,
  { dashboard = false } = {},
) {
  const serverDir = host.serverDir;
  const requireServer = createRequire(path.join(serverDir, "package.json"));
  const { createServer } = await import(
    pathToFileURL(path.join(serverDir, "node_modules/vite/dist/node/index.js"))
      .href
  );
  const react = (
    await import(
      pathToFileURL(
        path.join(
          serverDir,
          "node_modules/@vitejs/plugin-react/dist/index.mjs",
        ),
      ).href
    )
  ).default;
  const tailwind = (
    await import(
      pathToFileURL(
        path.join(serverDir, "node_modules/@tailwindcss/vite/dist/index.mjs"),
      ).href
    )
  ).default;
  const entry = `import React from 'react';import {createRoot} from 'react-dom/client';import {createInertiaApp} from '@inertiajs/react';
import '/resources/css/app.css';import Detail from '/resources/js/Pages/Submission/Detail.tsx';import Review from '/resources/js/Pages/Submission/Review.tsx';${dashboard ? "import Dashboard from '/resources/js/Pages/Dashboard.tsx';" : ""}
createInertiaApp({resolve:name=>${dashboard ? "name==='Dashboard'?Dashboard:" : ""}name==='Submission/Detail'?Detail:Review,setup:({el,App,props})=>createRoot(el).render(React.createElement(App,props))});`;
  const dev = await createServer({
    root: serverDir,
    configFile: false,
    plugins: [
      react(),
      tailwind(),
      {
        name: "workflow-web-fixture",
        resolveId: (id: string) =>
          id === "/__workflow_entry.tsx" ? id : undefined,
        load: (id: string) =>
          id === "/__workflow_entry.tsx" ? entry : undefined,
      },
    ],
    resolve: {
      alias: {
        "@": path.join(serverDir, "resources/js"),
        "ziggy-js": path.join(serverDir, "resources/js/ziggy.js"),
      },
      dedupe: ["react", "react-dom", "@inertiajs/react"],
    },
    server: { host: "127.0.0.1", port: 0, cors: true },
    cacheDir: path.join(host.artifacts, "vite-cache"),
    logLevel: "error",
  });
  try {
    await dev.listen();
    const address = dev.httpServer.address();
    assert.ok(address && typeof address !== "string");
    const viteOrigin = `http://127.0.0.1:${address.port}`;
    const template = `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="csrf-token" content="{{ csrf_token() }}">
  <script type="module">import RefreshRuntime from '${viteOrigin}/@react-refresh';RefreshRuntime.injectIntoGlobalHook(window);window.$RefreshReg$=()=>{};window.$RefreshSig$=()=>type=>type;window.__vite_plugin_react_preamble_installed__=true;</script>
  <script type="module" src="${viteOrigin}/@@vite/client"></script></head><body><div id="app" data-page="{{ json_encode($page) }}"></div><script type="module" src="${viteOrigin}/__workflow_entry.tsx"></script></body></html>`;
    writeFileSync(
      path.join(host.artifacts, "views/workflow-fixture.blade.php"),
      template,
    );
    Object.assign(host.env, {
      HIGHTEX_WORKFLOW_REVIEW: "1",
      SESSION_DRIVER: "file",
      SESSION_COOKIE: "hightex_workflow_fixture",
      SESSION_DOMAIN: "",
      SESSION_SECURE_COOKIE: "false",
      SESSION_SAME_SITE: "lax",
      LOG_CHANNEL: "single",
    });
    const fixture = host.initialize();
    assert.ok(fixture.submissionId);
    await host.start();
    return { fixture, requireServer, vite: dev };
  } catch (error) {
    await dev.close();
    throw error;
  }
}
