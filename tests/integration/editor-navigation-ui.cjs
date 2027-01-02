const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

exports.run = async ({ execute, until, win, artifacts }) => {
  await execute(
    `await waitSaved();
    await db.chapters.put({id:"fixture.attachment",content:[
      { type:"heading",attrs:{level:1,id:"appendix-a"},content:[{type:"text",text:"Survey"}] },p("Results")
    ]});
    window.application={isDev:false};
    window.editor.sourceFile=async()=>undefined;
    document.getElementById("root").style.cssText="height:100vh;display:flex;flex-direction:column";
    await window.config.set({editor:{pagination:true}});
    window.mountApplication()`,
  );
  await until(
    'window.applicationEditor&&!applicationEditor.isDestroyed&&document.querySelector("[data-chapter-picker-trigger]")&&!document.querySelector("[data-chapter-picker-trigger]").disabled',
  );
  await until('document.querySelector("[data-pagination-status]")');
  const original = await execute(
    "return JSON.stringify(applicationEditor.getJSON())",
  );
  await execute(`const {editorNotifications}=await import('/src/editor/notifications.ts');
    window.graphReads=0;const {Document}=await import('/src/editor/document/index.ts');const chapter=Document.current,original=chapter.graph.sync;
    chapter.graph.sync=function(...args){graphReads++;return original.apply(this,args)};
    editorNotifications.dispatch('chapter:update',{chapterId:chapter.getId(),chapter});`);
  await win.webContents.sendInputEvent({
    type: "keyDown",
    keyCode: "K",
    modifiers: ["meta"],
  });
  await win.webContents.sendInputEvent({
    type: "keyUp",
    keyCode: "K",
    modifiers: ["meta"],
  });
  await until('document.querySelector("[data-chapter-picker] [cmdk-input]")');
  await until(
    'Array.from(document.querySelectorAll("[cmdk-item]")).some(item=>item.textContent.includes("Metode Penelitian"))',
  );
  await execute(
    'await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);await Promise.all(document.querySelector("[data-chapter-picker]").getAnimations().map(animation=>animation.finished))',
  );
  fs.writeFileSync(
    path.join(artifacts, "chapter-picker.png"),
    await win.webContents.capturePage().then((image) => image.toPNG()),
  );
  const tree =
    await execute(`return {items:document.querySelectorAll('[cmdk-item]').length,
    active:!!document.querySelector('[cmdk-item][data-checked=true]'),focused:document.activeElement?.hasAttribute('cmdk-input'),
    nested:!!document.querySelector('.chapter-picker-heading'),overflow:document.querySelector('[data-chapter-picker]').getBoundingClientRect().width>window.innerWidth};`);
  await win.webContents.insertText("Metode");
  await until(
    'document.querySelector(".chapter-picker-heading:not([hidden])")',
  );
  const search = await execute(
    `return Array.from(document.querySelectorAll('[cmdk-item]')).filter(item=>!item.hidden).map(item=>item.textContent)`,
  );
  assert.ok(
    search.length > 0 && search.every((text) => text.includes("Metode")),
  );
  await execute(`window.headingNavigation=[];const {editorViewport}=await import('/src/editor/navigation.ts');
    const originalScroll=editorViewport.scrollTo;
    editorViewport.scrollTo=function(id){const container=document.getElementById('main-scroll');headingNavigation.push({id,exists:!!document.getElementById(id),height:container.clientHeight,scrollHeight:container.scrollHeight});return originalScroll.call(this,id)};`);
  await win.webContents.sendInputEvent({ type: "keyDown", keyCode: "ENTER" });
  await win.webContents.sendInputEvent({ type: "keyUp", keyCode: "ENTER" });
  await until('!document.querySelector("[data-chapter-picker]")');
  await execute(
    "await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame)",
  );
  const scrollDiagnostic = await execute(
    'return {calls:headingNavigation,chapter:applicationChapter(),scrollTop:document.getElementById("main-scroll").scrollTop}',
  );
  fs.writeFileSync(
    path.join(artifacts, "heading-scroll.json"),
    JSON.stringify(scrollDiagnostic, null, 2),
  );
  console.log("Heading scroll:", JSON.stringify(scrollDiagnostic));
  assert.ok(
    scrollDiagnostic.calls.length > 0 && scrollDiagnostic.calls[0].exists,
  );

  const after = await execute(
    "return JSON.stringify(applicationEditor.getJSON())",
  );
  assert.equal(after, original);
  await execute(
    'document.querySelector("[data-chapter-picker-trigger]").click()',
  );
  await until('document.querySelector("[data-chapter-picker]")');
  await execute(
    `Array.from(document.querySelectorAll('.chapter-picker-heading')).find(item=>item.getAttribute('data-value').startsWith('fixture.attachment:')).click()`,
  );
  await until(
    'window.applicationEditor&&window.applicationChapter()==="fixture.attachment"',
  );
  await until(
    '!document.querySelector("[data-chapter-picker-trigger]").disabled',
  );
  await until("headingNavigation.length>1&&headingNavigation.at(-1).exists");
  const targetNavigation = await execute(`
    await new Promise(requestAnimationFrame);
    const before=headingNavigation.length,page=document.getElementById('page');
    page.style.paddingTop='80px';
    await new Promise(resolve=>setTimeout(resolve,80));
    const followed=headingNavigation.length>before;
    document.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true}));
    const stoppedAt=headingNavigation.length;
    page.style.paddingTop='100px';
    await new Promise(resolve=>setTimeout(resolve,80));
    return {followed,stopped:headingNavigation.length===stoppedAt};
  `);
  assert.equal(targetNavigation.followed, true);
  assert.equal(targetNavigation.stopped, true);

  await execute(
    'document.querySelector("[data-chapter-picker-trigger]").click()',
  );
  await until('document.querySelector("[data-chapter-picker]")');
  await win.webContents.sendInputEvent({ type: "keyDown", keyCode: "ESCAPE" });
  await win.webContents.sendInputEvent({ type: "keyUp", keyCode: "ESCAPE" });
  await until('!document.querySelector("[data-chapter-picker]")');
  await execute('window.navigate("/document/fixture/1")');
  await until(
    'window.applicationEditor&&window.applicationChapter()==="fixture.1"&&document.querySelector("[data-pagination-status]")',
  );
  await execute(
    'document.getElementById("main-scroll").scrollTo({top:0,behavior:"instant"})',
  );
  await execute('document.querySelector("[data-tour=editor-settings-trigger]").click()');
  await until('document.querySelector("[data-slot=dialog-content]")');
  assert.equal(
    await execute(
      'return !!document.querySelector("[data-pagination-disable]")',
    ),
    false,
  );
  await win.webContents.sendInputEvent({ type: "keyDown", keyCode: "ESCAPE" });
  await win.webContents.sendInputEvent({ type: "keyUp", keyCode: "ESCAPE" });
  await until('!document.querySelector("[data-slot=dialog-content]")');
  // The fixture window is hidden. Check its actual DOM focus after each transition.
  await until("document.activeElement === applicationEditor.view.dom");
  const sourceBeforeSearch = await execute(`
    const doc = applicationEditor.state.doc;
    const positions = [];
    doc.descendants((node, pos) => {
      if (!node.isText) return;
      for (const match of node.text.matchAll(/pengguna/g)) positions.push(pos + match.index);
    });
    const from = positions[1];
    applicationEditor.commands.setTextSelection({ from, to: from + "pengguna".length });
    return JSON.stringify(applicationEditor.getJSON());
  `);
  await execute('document.querySelector("[data-tour=editor-search]").click()');
  await until('document.activeElement === document.querySelector("[data-find-replace] input")');
  assert.deepEqual(await execute(`
    const input = document.activeElement;
    const search = applicationEditor.storage.searchReplace;
    return [input.value, input.selectionStart, input.selectionEnd, search.currentIndex,
      search.results[search.currentIndex]?.from === applicationEditor.state.selection.from];
  `), ["pengguna", 0, 8, 1, true]);
  const press = (keyCode, modifiers = []) => {
    win.webContents.sendInputEvent({ type: "keyDown", keyCode, modifiers });
    win.webContents.sendInputEvent({ type: "keyUp", keyCode, modifiers });
  };
  press("ENTER");
  await until("applicationEditor.storage.searchReplace.currentIndex === 2");
  press("ENTER", ["shift"]);
  await until("applicationEditor.storage.searchReplace.currentIndex === 1");
  press("H", ["control"]);
  await until('document.querySelectorAll("[data-find-replace] input").length === 2');
  await execute('await new Promise(resolve => setTimeout(resolve, 200))');
  fs.writeFileSync(
    path.join(artifacts, "find-replace.png"),
    await win.webContents.capturePage().then(image => image.toPNG()),
  );
  await execute(`
    const input = document.activeElement;
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "k", ctrlKey: true, bubbles: true, cancelable: true }));
  `);
  assert.equal(await execute('return !!document.querySelector("[data-chapter-picker]")'), false);
  win.webContents.sendInputEvent({ type: "keyDown", keyCode: "ESCAPE" });
  win.webContents.sendInputEvent({ type: "keyUp", keyCode: "ESCAPE" });
  await until('!document.querySelector("[data-find-replace]")');
  await until("document.activeElement === applicationEditor.view.dom");
  assert.equal(await execute('return !!document.querySelector(".search-highlight-active")'), false);
  assert.equal(await execute('return JSON.stringify(applicationEditor.getJSON())'), sourceBeforeSearch);
  await execute(`
    applicationEditor.view.dom.dispatchEvent(new KeyboardEvent("keydown", {
      key: "=", ctrlKey: true, bubbles: true, cancelable: true,
    }));
  `);
  await until('document.querySelector("[data-zoom-controls]").textContent.includes("110%")');
  await execute('document.querySelector("[data-zoom-controls] [aria-keyshortcuts]").click()');
  await until('document.querySelector("[data-zoom-controls]").textContent.includes("100%")');
  fs.writeFileSync(
    path.join(artifacts, "pagination-controls.png"),
    await win.webContents.capturePage().then((image) => image.toPNG()),
  );
  const [width, height] = win.getSize();
  const sourceBeforeResize = await execute("return JSON.stringify(applicationEditor.getJSON())");
  win.setSize(760, height);
  await until("innerWidth === 760");
  assert.ok(await execute(`
    return Array.from(document.querySelectorAll('.writing-tools-row > .writing-tool-group')).every(group => {
      const box = group.getBoundingClientRect();
      return box.left >= 0 && box.right <= innerWidth;
    });
  `));
  // Formatting occupies its own row at 760px. Exercise an actually overflowing row.
  win.setSize(440, height);
  await until('document.querySelector(".writing-scroll.end:not([hidden])")');
  await execute('document.querySelector(".writing-scroll.end").click()');
  await until('document.querySelector(".writing-scrollport").scrollLeft > 0');
  assert.ok(await execute(`
    return ["editor-save", "editor-settings-trigger"].every(name => {
      const box=document.querySelector('[data-tour="'+name+'"]').getBoundingClientRect();
      return box.left >= 0 && box.right <= innerWidth;
    });
  `));
  await until('!document.querySelector(".writing-scroll.start").hidden');
  assert.equal(
    await execute("return JSON.stringify(applicationEditor.getJSON())"),
    sourceBeforeResize,
  );
  fs.writeFileSync(
    path.join(artifacts, "compact-toolbar.png"),
    await win.webContents.capturePage().then(image => image.toPNG()),
  );
  // ProseMirror maps Control-H to Backspace on macOS. Exercise the editor's platform modifier.
  await execute(`
    applicationEditor.view.dom.dispatchEvent(new KeyboardEvent("keydown", {
      key: "h", metaKey: ${process.platform === "darwin"}, ctrlKey: ${process.platform !== "darwin"},
      bubbles: true, cancelable: true,
    }));
  `);
  await until('document.querySelectorAll("[data-find-replace] input").length === 2');
  await win.webContents.insertText("zzzzzz");
  await until('document.querySelector("[data-find-replace] [role=status]").textContent.length > 0 && !applicationEditor.storage.searchReplace.results.length');
  assert.ok(await execute(`
    const panel = document.querySelector("[data-find-replace]");
    return panel.scrollWidth <= panel.clientWidth &&
      Array.from(panel.querySelectorAll("input")).every(input => input.clientWidth >= 48);
  `));
  await execute('document.querySelector("[data-find-replace] [aria-expanded]").focus()');
  press("ESCAPE");
  await until('!document.querySelector("[data-find-replace]")');
  assert.equal(await execute("return JSON.stringify(applicationEditor.getJSON())"), sourceBeforeResize);
  win.setSize(width, height);
  assert.equal(tree.active, true);
  assert.equal(tree.focused, true);
  assert.equal(tree.nested, true);
  assert.equal(tree.overflow, false);
  assert.equal(await execute("return graphReads"), 0);
  const report = {
    targetNavigation,
    graphReads: 0,
    ...tree,
    search,
    unchangedSource: true,
    options: true,
    headingScroll: true,
    crossChapter: true,
    escape: true,
  };
  fs.writeFileSync(
    path.join(artifacts, "navigation-ui.json"),
    JSON.stringify(report, null, 2),
  );
  console.log(
    "PASS chapter picker and pagination UI:",
    artifacts,
    JSON.stringify(report),
  );
};
