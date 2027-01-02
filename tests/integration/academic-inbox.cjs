// Render the real Cloud inbox in an isolated Electron window. Only the preload APIs are simulated.
const { app, BrowserWindow } = require("electron");
const { buildSync } = require("esbuild");
const assert = require("node:assert/strict");
const { mkdtempSync, writeFileSync } = require("node:fs");
const path = require("node:path");
const { tmpdir } = require("node:os");

const dir = mkdtempSync(path.join(tmpdir(), "hightex-academic-inbox-"));
app.setPath("userData", dir);

const fixture = `
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { InboxProvider } from "@/components/inbox/inbox-provider";
import { NotificationHistory } from "@/components/inbox/notification-history";
import { UserContext } from "@/context/user-context";
import { setCurrentLanguage } from "@/utils/lang";

setCurrentLanguage("id");
window.refreshes = 0;
window.opened = [];
window.file = { openExternal: async url => window.opened.push(url) };
window.workspaces = {
  state: async () => ({ activeId: "cloud", profiles: [{id:"cloud",type:"cloud",accountId:"1"}] }),
  onChange: () => () => {},
};
const notice = { id:"2", kind:"academic", title:"Jadwal ujian", read:false, target:null, createdAt:"2035-03-07T02:00:00Z" };
const items = [{ ...notice, id:"1", kind:"announcement", title:"Kabar HighTex", read:true }];
window.pushAcademic = () => { items.unshift(notice); window.changed(); };
window.hightex = { inbox: {
  onChange: fn => { window.changed = fn; return () => {}; },
  page: async ({filter}) => ({
    accountId:"1", items:items.filter(i => filter==="all" || i.kind===filter),
    unreadCount:items.filter(i => !i.read).length, nextBefore:null
  }),
  read: async id => {
    if (id !== "2") throw Error("Wrong notice");
    notice.read = true;
    window.changed();
    return { title:notice.title, body:"**Ruang 1**\\n\\n- [Panduan](https://example.org/docs)\\n- [Lokal](file:///tmp/abc)" };
  },
}};
const session = { user:{id:"1"}, refresh:async () => { window.refreshes++; } };
createRoot(document.getElementById("root")).render(
  <MemoryRouter><UserContext.Provider value={session}>
    <InboxProvider><NotificationHistory /></InboxProvider>
  </UserContext.Provider></MemoryRouter>
);`;

app.whenReady().then(async () => {
  buildSync({
    stdin: { contents: fixture, resolveDir: process.cwd(), loader: "tsx" },
    alias: { "@": path.resolve("src") }, jsx: "automatic", bundle: true,
    outfile: path.join(dir, "inbox.js"), define: { "process.env.NODE_ENV": '"production"' },
  });
  const html = path.join(dir, "index.html");
  writeFileSync(html, '<!doctype html><div id="root"></div><script src="inbox.js"></script>');
  const win = new BrowserWindow({ show:false, webPreferences:{ sandbox:true, backgroundThrottling:false } });
  let windows = 0;
  win.webContents.setWindowOpenHandler(() => { windows++; return { action: "deny" }; });
  const run = source => win.webContents.executeJavaScript(source);
  const until = async source => {
    for (let i = 0; i < 100; i++) {
      if (await run(source)) return;
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    throw Error("Timed out waiting for " + source);
  };
  await win.loadFile(html);
  const academic = '[data-inbox-action="academic"]';
  const announcement = '[data-inbox-action="announcement"]';
  await until(`!!document.querySelector('${announcement}')`);
  await run("window.pushAcademic()");
  await until(`!!document.querySelector('${academic}') && window.refreshes === 1`);
  await run(`Array.from(document.querySelectorAll('[data-tour="inbox-filters"] button')).find(b => b.textContent === 'Akademik').click()`);
  await until(`!!document.querySelector('${academic}') && !document.querySelector('${announcement}')`);
  await run(`document.querySelector('${academic}').click()`);
  await until(`document.querySelector('[role=dialog] strong')?.textContent === 'Ruang 1'`);
  assert.equal(await run("document.querySelectorAll('[role=dialog] a, [role=dialog] li button').length"), 1);
  await run("document.querySelector('[role=dialog] li button').click()");
  assert.deepEqual(await run("window.opened"), ["https://example.org/docs"]);
  assert.equal(await run("window.refreshes"), 1);
  assert.equal(windows, 0);
  console.log("PASS academic push, profile refresh, filtering, read, Markdown and external link dispatch");
  app.exit(0);
}).catch(error => {
  console.error(error);
  app.exit(1);
});
