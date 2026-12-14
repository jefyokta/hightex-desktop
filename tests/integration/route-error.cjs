const { app, BrowserWindow } = require("electron");
const { createServer } = require("node:http");
const { mkdtempSync, writeFileSync } = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const assert = require("node:assert/strict");

const artifacts = mkdtempSync(
  path.join(os.tmpdir(), "hightex-route-error-"),
);
app.setPath("userData", artifacts);
app.disableHardwareAcceleration();

let vite, server, win;
const html = `<!doctype html><html><body><div id="root"></div><script type="module">
import React from 'react';
import {createRoot} from 'react-dom/client';
import {createBrowserRouter, Outlet, RouterProvider} from 'react-router-dom';
import {ConfigContextProvider} from '/src/context/config-context.tsx';
import {RouteErrorPage} from '/src/pages/route-error.tsx';
import '/src/App.css';
history.replaceState(null,'','/not-a-route');
let config={language:'en',theme:'light'}, configListener;
window.config={get:()=>config,ready:async()=>config,onChange:fn=>{configListener=fn;return()=>{configListener=null}}};
window.updateConfig=patch=>{config={...config,...patch};configListener?.(config)};
window.restartCalls=0;window.failRestart=false;
window.application={restart:async()=>{window.restartCalls++;if(window.failRestart)throw Error('Restart failed')}};
const router=createBrowserRouter([{element:React.createElement(Outlet),errorElement:React.createElement(RouteErrorPage),children:[{path:'/',element:React.createElement('main',{'data-route-home':true},'Home') }]}]);
createRoot(document.getElementById('root')).render(React.createElement(ConfigContextProvider,null,React.createElement(RouterProvider,{router})));
</script></body></html>`;

const execute = (code) =>
  win.webContents.executeJavaScript(
    `(async()=>await eval(${JSON.stringify(code)}))()`,
    true,
  );

async function until(code) {
  const end = Date.now() + 10000;
  while (!(await execute(`Boolean(${code})`))) {
    if (Date.now() > end) throw Error(`Timed out: ${code}`);
    await new Promise((resolve) => setTimeout(resolve, 30));
  }
}

async function screenshot(name) {
  await execute(
    "Promise.all(document.getAnimations().map(animation=>animation.finished.catch(()=>{}))).then(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))",
  );
  writeFileSync(path.join(artifacts, name), (await win.webContents.capturePage()).toPNG());
}

app
  .whenReady()
  .then(async () => {
    const project = path.resolve(__dirname, "../..");
    const { createServer: createVite } = await import("vite");
    vite = await createVite({
      configFile: false,
      root: project,
      cacheDir: path.join(artifacts, "vite"),
      plugins: [
        (await import("@vitejs/plugin-react")).default(),
        (await import("@tailwindcss/vite")).default(),
      ],
      resolve: { alias: { "@": path.join(project, "src") } },
      server: { middlewareMode: true, hmr: false },
      logLevel: "error",
    });
    server = createServer(async (request, response) => {
      if (request.url === "/") {
        response.setHeader("content-type", "text/html");
        response.end(await vite.transformIndexHtml("/", html));
      } else {
        vite.middlewares(request, response, () => {
          response.writeHead(404);
          response.end();
        });
      }
    });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    win = new BrowserWindow({
      show: false,
      width: 1360,
      height: 900,
      webPreferences: { contextIsolation: true, backgroundThrottling: false },
    });
    await win.loadURL(`http://127.0.0.1:${server.address().port}/`);
    await until(
      `document.querySelector("h1")?.textContent==="You shouldn't be here."`,
    );
    const bounds = await execute(
      '(()=>{const layout=document.querySelector("main > div.mx-auto").getBoundingClientRect();return {viewport:{width:innerWidth,height:innerHeight},layout:layout.toJSON(),artwork:document.querySelector("aside").getBoundingClientRect().toJSON()}})()',
    );
    assert(bounds.layout.width > 1000, JSON.stringify(bounds));
    assert(bounds.artwork.width > 300, JSON.stringify(bounds));
    assert(
      bounds.layout.left >= 0 && bounds.layout.right <= bounds.viewport.width,
      JSON.stringify(bounds),
    );
    await screenshot("route-error-light.png");

    await execute(
      'document.querySelector("nav button").click()',
    );
    await until("window.restartCalls===1");
    await execute("window.failRestart=true;document.querySelector('nav button').click()");
    await until('document.querySelector("[role=alert]")');

    await execute("window.updateConfig({theme:'dark',language:'id'})");
    await until(
      'document.documentElement.classList.contains("dark")&&document.querySelector("h1")?.textContent==="Kamu seharusnya tidak berada di sini."',
    );
    await screenshot("route-error-dark-id.png");

    win.setSize(480, 760);
    await until("innerWidth < 640 && innerHeight > 500");
    const narrowBounds = await execute(
      '(()=>{const layout=document.querySelector("main > div.mx-auto").getBoundingClientRect();return {width:innerWidth,scrollWidth:document.documentElement.scrollWidth,left:layout.left,right:layout.right}})()',
    );
    assert(narrowBounds.scrollWidth <= narrowBounds.width + 1);
    assert(narrowBounds.left >= 0 && narrowBounds.right <= narrowBounds.width);
    await screenshot("route-error-narrow.png");

    await execute('document.querySelector(\'nav a[href="/"]\').click()');
    await until('document.querySelector("[data-route-home]")');
    console.log(
      JSON.stringify({
        result: "PASS",
        scope:
          "unmatched route recovery, themed wide layout, home navigation, restart action/failure feedback, dark Indonesian localization",
        artifacts,
      }),
    );
  })
  .then(async () => {
    win?.destroy();
    server?.close();
    await vite?.close();
    app.exit(0);
  })
  .catch(async (error) => {
    console.error(error);
    win?.destroy();
    server?.close();
    await vite?.close();
    app.exit(1);
  });
