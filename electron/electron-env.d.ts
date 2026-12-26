/// <reference types="vite-plugin-electron/electron-env" />

declare namespace NodeJS {
  interface ProcessEnv {
    /** Shared parent of the renderer (dist) and Electron bundles (dist-electron). */
    APP_ROOT: string;
    /** Public assets live in public during development and dist after bundling. */
    VITE_PUBLIC: string;
  }
}

// The renderer receives this bridge from preload/index.ts.
interface Window {
  ipcRenderer: import("electron").IpcRenderer;
}
