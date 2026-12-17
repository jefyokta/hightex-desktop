import { defineConfig } from "vite";
import fs from "node:fs";
import path from "node:path";
import electron from "vite-plugin-electron/simple";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import {
  reloadElectronDev,
  startElectronDev,
} from "./tooling/start-electron-dev";

const source = path.resolve(__dirname, "src");

// https://vitejs.dev/config/
export default defineConfig({
  base: "/",
  server: {
    host: "127.0.0.1",
    port: 5173,
    strictPort: true,
  },
  plugins: [
    {
      name: "hightex-clean-electron-output",
      apply: "build",
      buildStart() {
        fs.rmSync(path.resolve(__dirname, "dist-electron"), {
          recursive: true,
          force: true,
        });
      },
    },
    {
      name: "hightex-profile-hmr",
      apply: "serve",
      configResolved(config) {
        if (config.server.hmr === false) return;
        // The renderer's hightex:// origin cannot resolve a WebSocket host.
        // Use Vite's configured port, including a CLI --port override.
        config.server.hmr = {
          ...(typeof config.server.hmr === "object" ? config.server.hmr : {}),
          protocol: "ws",
          host: "127.0.0.1",
          clientPort: config.server.port ?? 5173,
        };
      },
    },
    react(),

    // The sandboxed renderer uses the preload bridge and browser dependencies.
    // The Electron renderer plugin's Node shims override PostCSS's browser mappings.
    electron({
      main: {
        onstart: startElectronDev,
        // Shortcut of `build.lib.entry`.
        entry: "electron/main/index.ts",
        vite: {
          build: {
            rollupOptions: {
              external: ["bufferutil", "utf-8-validate", "better-sqlite3"],
            },
          },
          resolve: {
            alias: {
              "@main": path.resolve(__dirname, "./electron"),
              "@": source,
            },
          },
        },
      },
      preload: {
        onstart: reloadElectronDev,
        // Shortcut of `build.rollupOptions.input`.
        // Preload scripts may contain Web assets, so use the `build.rollupOptions.input` instead `build.lib.entry`.
        input: path.join(__dirname, "electron/preload/index.ts"),
      },
    }),
    tailwindcss(),
  ],
  resolve: {
    alias: {
      dexie: path.resolve(__dirname, "node_modules/dexie"),
      "@": source,
    },
  },
});
