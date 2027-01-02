// HIGHTEX_EDITOR_UX=1 electron tests/integration/editor-pagination.cjs
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

exports.run = async ({ execute, until, win, artifacts }) => {
  const wait = code => until(code, 5000);
  const key = key => execute(`document.activeElement.dispatchEvent(new KeyboardEvent("keydown", {
    key:${JSON.stringify(key)}, bubbles:true, cancelable:true
  }))`);
  const click = selector => execute(`document.querySelector(${JSON.stringify(selector)}).click()`);
  const screenshot = async name => {
    await execute("await new Promise(resolve=>setTimeout(resolve,180))");
    fs.writeFileSync(path.join(artifacts, name + ".png"), (await win.webContents.capturePage()).toPNG());
  };
  await execute(`
    await waitSaved(); window.application = {isDev:false}; window.editor.sourceFile=async()=>undefined;
    await import('/src/css/workspace.css');
    await db.chapters.put({id:"fixture.1",content:[
      {type:"heading",attrs:{level:1},content:[{type:"text",text:"Introduction"}]},
      p("First paragraph"),{type:"paragraph"},{type:"paragraph"},p("End")
    ]});
    await db.chapters.put({id:"fixture.attachment",content:[
      {type:"heading",attrs:{level:1,id:"appendix-id"},content:[{type:"text",text:"Survey"}]},p("Notes")
    ]});
    document.getElementById("root").style.cssText="height:100vh;display:flex;flex-direction:column";
    mountApplication();
  `);
  await until('window.applicationEditor && !applicationEditor.isDestroyed && document.querySelector("[data-tour=editor-grid]")');
  assert.ok(await execute(`
    return ["Grid","Table","Insert diagram"].every(name=>{
      const button=document.querySelector('button[aria-label="'+name+'"][title="'+name+'"]');
      if (!button || button.textContent.trim() || !button.querySelector("svg")) return false;
      button.focus();
      return document.activeElement===button;
    });
  `), "insertion tools need icons, accessible names and keyboard focus");
  await execute(`
    window.ed=applicationEditor;
    window.bodyAt = index => {
      const dom=ed.view.dom.querySelectorAll(":scope > p")[index];
      ed.commands.setTextSelection(ed.view.posAtDOM(dom,0));
      ed.view.focus();
    };
    window.menu=()=>document.querySelector("[data-slash-menu]");
    window.enterText = text => ed.commands.insertContent(text);
    window.original = JSON.stringify(ed.getJSON());
    bodyAt(1);
  `);
  await wait('ed.view.dom.querySelectorAll("[data-slash-hint]").length===1');
  await execute('ed.view.dom.blur()');
  await wait('getComputedStyle(ed.view.dom.querySelector("[data-slash-hint]"),"::before").content==="none"');
  await execute('bodyAt(2); enterText("/");');
  await wait('menu()?.querySelectorAll("button").length > 8');
  assert.equal(await execute('return ed.view.dom.querySelectorAll("[data-slash-hint]").length'), 0);
  await screenshot("menu");
  await key("ArrowDown");
  await key("ArrowUp");
  await key("Escape");
  await wait("!menu()");
  assert.ok(await execute('return ed.state.doc.textContent.includes("/")'));
  await execute('ed.commands.deleteRange({from:ed.state.selection.from-1,to:ed.state.selection.from}); enterText("Before /tabel after"); ed.commands.setTextSelection(ed.state.selection.from-6)');
  await wait('menu()?.querySelectorAll("button").length===1');
  const typed = await execute('return JSON.stringify(ed.getJSON())');
  await key("Enter");
  await wait('document.querySelector("[data-table-picker=table]")');
  await key("Escape");
  await wait('!document.querySelector("[data-table-picker]")');
  assert.equal(await execute('return JSON.stringify(ed.getJSON())'), typed);
  await execute('const pos = ed.state.selection.from; bodyAt(0); ed.commands.setTextSelection(pos); ed.view.focus()');
  await wait('!!menu()');
  await click("[data-slash-menu] button");
  await wait('document.querySelector("[data-table-picker=table]")');
  await click('[data-table-picker=table] .table-size-cell:nth-child(10)');
  await wait('ed.view.dom.querySelector("figure[data-type=figureTable] table")');
  await execute('window.insertedTable=ed.getJSON().content.find(node=>node.type==="figureTable")');
  assert.ok(await execute('return insertedTable.attrs.id && insertedTable.content[0].type==="figcaption"'));
  assert.ok(await execute('return !ed.state.doc.textContent.includes("/tabel") && ed.state.doc.textContent.includes("Before ") && ed.state.doc.textContent.includes(" after")'));
  await wait('!document.querySelector("[data-table-picker=table]")');
  await execute('ed.commands.undo()');
  assert.equal(await execute('return JSON.stringify(ed.getJSON())'), typed);
  await execute('bodyAt(1); enterText("/grid")');
  await wait('menu()?.textContent.includes("Grid")');
  await key("Enter");
  await wait('document.querySelector("[data-table-picker=grid]")');
  await click('[data-table-picker=grid] .table-size-cell:nth-child(10)');
  await wait('ed.view.dom.querySelector("table") && !ed.view.dom.querySelector("figcaption")');
  await wait('!document.querySelector("[data-table-picker=grid]")');
  await execute('bodyAt(0); enterText("/gambar")');
  await wait('menu()?.textContent.includes("Image") || menu()?.textContent.includes("Gambar")');
  await key("Enter");
  await wait('ed.view.dom.querySelector("[data-empty-image]") && ed.view.dom.querySelector(".node-image img").complete');
  assert.equal(await execute('return ed.view.dom.querySelector(".node-image img").offsetHeight'), 200);
  await screenshot("empty-image");
  await execute(`
    window.imgPos=()=>{let at;ed.state.doc.descendants((node,pos)=>{if(node.type.name==="image")at=pos});return at};
    ed.view.dispatch(ed.state.tr.setNodeAttribute(imgPos(),"src","missing-fixture"));
  `);
  await wait('ed.view.dom.querySelector("[data-image-status=missing]") && !ed.view.dom.querySelector("[data-empty-image]")');
  await execute(`
    window.missingBefore=JSON.stringify(ed.state.doc.nodeAt(imgPos()).attrs);
    const input=ed.view.dom.querySelector(".node-image input");
    input.dispatchEvent(new Event("cancel",{bubbles:true}));
    if (JSON.stringify(ed.state.doc.nodeAt(imgPos()).attrs)!==missingBefore) throw Error("cancel changed image");
    const bad=new DataTransfer();
    bad.items.add(new File(["not an image"],"broken.png",{type:"image/png"}));
    input.files=bad.files;
    input.dispatchEvent(new Event("change",{bubbles:true}));
  `);
  await wait('notices.getHistory().some(entry=>entry.title==="Image Convert Error")');
  assert.ok(await execute('return JSON.stringify(ed.state.doc.nodeAt(imgPos()).attrs)===missingBefore'));
  await execute(`
    const canvas=document.createElement("canvas");
    canvas.width=80; canvas.height=50;
    canvas.getContext("2d").fillRect(0,0,80,50);
    const file=await new Promise(resolve=>canvas.toBlob(resolve));
    const transfer=new DataTransfer();
    transfer.items.add(new File([file],"test.png",{type:"image/png"}));
    const input=ed.view.dom.querySelector(".node-image input");
    input.files=transfer.files;
    input.dispatchEvent(new Event("change",{bubbles:true}));
  `);
  await wait('ed.view.dom.querySelector("[data-image-status=ready]")');
  assert.equal(await execute('return ed.view.dom.querySelector(".node-image img").offsetHeight'), 125);
  await execute(`
    window.uploaded=ed.state.doc.nodeAt(imgPos()).attrs.src;
    ed.commands.undo();
  `);
  assert.equal(await execute("return ed.state.doc.nodeAt(imgPos()).attrs.src"), "missing-fixture");
  await execute('ed.commands.redo()');
  assert.ok(await execute("return ed.state.doc.nodeAt(imgPos()).attrs.src===uploaded"));
  await execute('bodyAt(0); enterText("/sitasi")');
  await wait('menu()?.querySelector("button")');
  await key("Enter");
  await wait('document.querySelector("[data-reference-picker-dialog]")');
  await key("Escape");
  await wait('!document.querySelector("[data-reference-picker-dialog]")');
  await execute(`
    const table=insertedTable;
    const figure={type:"imageFigure",attrs:{id:"image-id",figureId:"image-figure"},content:[
      {type:"image",attrs:{src:uploaded}},{type:"figcaption",content:[{type:"text",text:"Source"}]}
    ]};
    ed.commands.setContent({type:"doc",content:[ed.getJSON().content[0],p("See "),
      table,figure,{type:"blockMath",attrs:{id:"eq-id",latex:"x=1"}},p("End")]});
    await waitSaved();
    window.refs=editor=>{
      const targets=[];
      editor.state.doc.descendants(node=>{if(node.type.name==="refComponent")targets.push(node.attrs.link)});
      return targets;
    };
    window.tail=()=>{ed.commands.setTextSelection(ed.state.doc.content.size-1);ed.view.focus()};
    tail();enterText(" 21/04/2026 https://example.org/diagram ");
  `);
  assert.equal(await execute("return !!menu()"), false);
  const expected = ["image-id",await execute("return insertedTable.attrs.id"),"eq-id","appendix-id"];
  for (const [index, name] of ["img","table","eq","head"].entries()) {
    await execute(`tail();enterText(" /${name}")`);
    await wait('menu()?.querySelector("button")');
    await key("Enter");
    await wait(`refs(ed).length===${index+1}`);
    assert.deepEqual(await execute("return refs(ed)"),expected.slice(0,index+1));
  }
  await execute(`
    const {workspaceTemplates}=await import("/src/editor/diagram/templates.ts");
    const {templates}=await import("/src/editor/diagram/source.ts");
    workspaceTemplates.save("Flow", templates.sequence);
    tail(); enterText(" /diagram");
  `);
  await wait('menu()?.querySelector("button")');
  await key("Enter");
  await wait('document.querySelector("dialog [data-browse-templates]")');
  await click("dialog [data-browse-templates]");
  await click("dialog [data-template=Flow]");
  await until('document.querySelector("dialog [data-template=Flow][aria-pressed=true]") && document.querySelector("dialog footer button:last-child:enabled")');
  await screenshot("template");
  await click("dialog footer button:last-child");
  await wait('document.querySelector("dialog textarea")?.value.startsWith("sequenceDiagram")');
  await click("dialog footer button:last-child");
  await until('!document.querySelector("dialog") && ed.view.dom.querySelectorAll("[data-image-status=ready]").length===2');
  await execute(`
    await waitSaved();
    window.savedBody=JSON.stringify(ed.getJSON().content.slice(1));
    navigate("/document/fixture/attachment");
  `);
  await until('window.applicationEditor && applicationChapter()==="fixture.attachment"');
  await execute('navigate("/document/fixture/1")');
  await until('window.applicationEditor && applicationChapter()==="fixture.1"');
  assert.deepEqual(await execute("return refs(applicationEditor)"),expected);
  assert.ok(await execute("return JSON.stringify(applicationEditor.getJSON().content.slice(1))===savedBody"));
  await execute(`
    window.ed=applicationEditor;
    const {setCurrentLanguage}=await import("/src/utils/lang.ts");
    setCurrentLanguage("id");
    document.documentElement.classList.add("dark");
    tail(); enterText(" /");
  `);
  await wait('menu()?.textContent.includes("Sisipkan") && menu().textContent.includes("Referensi")');
  await screenshot("menu-id-dark");
  await execute('ed.view.focus()');
  await key("Escape");
  await wait("!menu()");
  await execute(`
    const {ReviewState}=await import("/src/editor/review-state.ts");
    window.lockReview=()=>new ReviewState(ed);
    window.startCommand=term=>{
      ed.commands.setContent({type:"doc",content:[ed.getJSON().content[0],p("Test"),{type:"paragraph"}]});
      bodyAt(1);
      enterText("/"+term);
    };
  `);
  for (const [term,type] of [["h2","heading"],["h3","heading"],["daftar","orderedList"],
      ["kode","codeBlock"],["halaman","horizontalRule"],["titik","dots"],["baris","hardBreak"]]) {
    await execute(`startCommand("${term}")`);
    await wait("menu()?.querySelector('button')");
    await key("Enter");
    assert.ok(await execute(`return JSON.stringify(ed.getJSON().content.slice(1)).includes('"type":"${type}"') &&
      !ed.state.doc.textContent.includes("/${term}")`), term);
  }
  for (const term of ["rumus","inline"]) {
    await execute(`startCommand("${term}")`);
    await wait("menu()?.querySelector('button')");
    await key("Enter");
    await wait('document.querySelector(".formula-dialog")');
    await execute('Array.from(document.querySelectorAll(".formula-dialog button")).find(b=>b.textContent==="LaTeX").click()');
    await wait('document.querySelector(".formula-dialog textarea")');
    await win.webContents.insertText("x=1");
    await wait('document.querySelector(".formula-dialog footer button:last-child:enabled")');
    await click(".formula-dialog footer button:last-child");
    const type = term === "inline" ? "mathInline" : "blockMath";
    assert.ok(await execute(`return JSON.stringify(ed.getJSON()).includes('"type":"${type}"') && !ed.state.doc.textContent.includes("/${term}")`), term);
  }
  await execute('startCommand("tabel")');
  await wait("menu()?.querySelector('button')");
  await key("Enter");
  await wait('document.querySelector("[data-table-picker=table]")');
  await execute('window.review=lockReview()');
  await click('[data-table-picker=table] .table-size-cell:nth-child(10)');
  assert.ok(await execute('return ed.state.doc===review.base.doc && ed.state.doc.textContent.endsWith("/tabel")'));
  await execute('review.close(); ed.setEditable(false); ed.commands.setTextSelection(18)');
  assert.equal(await execute("return !!menu()"), false);
  console.log("PASS table, grid, hint, undo, cancellation, images, citations and four references after reopening", artifacts);
  assert.deepEqual(await execute("return window.errors"), []);
};
