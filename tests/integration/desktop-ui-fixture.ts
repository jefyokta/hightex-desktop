// Isolated renderer host shared by desktop workflow fixtures; never starts the app.
import assert from "node:assert/strict";
import path from "node:path";
import { createRequire } from "node:module";
import { createServer, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
import { desktopRoot } from "./workflow-fixture";

export async function desktopUIFixture({
  artifacts,
  entry,
  entryName,
  serve,
  preview = false,
  serverDir,
  chromePath,
  plugins = [],
}: {
  artifacts: string;
  entry: string;
  entryName: string;
  serve(url: string): boolean;
  preview?: boolean;
  serverDir?: string;
  chromePath?: string;
  plugins?: Plugin[];
}) {
  const virtual = `/__${entryName}.tsx`;
  const dev = await createServer({
    root: desktopRoot,
    configFile: false,
    cacheDir: path.join(artifacts, "vite"),
    logLevel: "error",
    plugins: [
      ...plugins,
      react(),
      tailwind(),
      {
        name: entryName,
        resolveId: (id) => (id === virtual ? id : undefined),
        load: (id) => (id === virtual ? entry : undefined),
        configureServer(server) {
          server.middlewares.use(async (req, res, next) => {
            if (preview && req.url?.startsWith("/submission/print/")) {
              res.setHeader("Content-Type", "text/html");
              res.end(
                `<html><body>Preview transport fixture<script>const request=new URLSearchParams(location.search).get('request');parent.postMessage({type:'snapshot:preview:ready',request},location.origin);addEventListener('message',event=>{if(event.data.type==='snapshot:preview:init')parent.postMessage({type:'snapshot:preview:rendered',request},location.origin)})</script></body></html>`,
              );
              return;
            }
            if (!serve(req.url ?? "")) return next();
            const html = await server.transformIndexHtml(
              "/",
              `<html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="root"></div><script type="module" src="${virtual}"></script></body></html>`,
            );
            res.setHeader("Content-Type", "text/html");
            res.end(html);
          });
        },
      },
    ],
    resolve: {
      alias: { "@": path.join(desktopRoot, "src") },
      dedupe: ["react", "react-dom"],
    },
    server: { host: "127.0.0.1", port: 0 },
  });
  let browser: { close(): Promise<void> } | undefined;
  try {
    await dev.listen();
    const address = dev.httpServer!.address();
    assert.ok(address && typeof address !== "string");
    // Puppeteer is installed by the companion server; resolve from that checkout.
    const requireServer = createRequire(
      path.join(
        path.resolve(serverDir ?? path.join(desktopRoot, "../hightex")),
        "package.json",
      ),
    );
    const chrome = await requireServer("puppeteer").launch({
      headless: true,
      pipe: true,
      timeout: 10000,
      executablePath:
        chromePath ??
        "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
      userDataDir: path.join(artifacts, "chrome"),
    });
    browser = chrome;
    const page = await chrome.newPage();
    page.setDefaultTimeout(14000);
    return {
      page,
      origin: `http://127.0.0.1:${address.port}`,
      async close() {
        try {
          await chrome.close();
        } finally {
          await dev.close();
        }
      },
    };
  } catch (error) {
    try {
      await browser?.close();
    } finally {
      await dev.close();
    }
    throw error;
  }
}
