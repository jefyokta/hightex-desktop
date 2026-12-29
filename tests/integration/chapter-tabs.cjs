const assert = require("node:assert/strict");

const { app } = require("electron");
const { writeFileSync } = require("node:fs");
const path = require("node:path");

exports.run = async ({execute, until, win, artifacts}) => {
  const capture = async name => writeFileSync(path.join(artifacts, name + ".png"), (await win.webContents.capturePage()).toPNG());
  console.log("Editor UX artifacts", artifacts);
  await execute(`
    await waitSaved();
    window.application={isDev:false};
    window.editor.sourceFile=async()=>undefined;
    await window.config.set({editor:{pagination:true,chapterTabs:true}});
    const {Document}=await import('/src/editor/document/index.ts');
    const {events}=await import('/src/editor/event/index.ts');
    const {desktopEditorHost}=await import('/src/workspaces/editor-session.ts');
    const {PaginationView}=await import('/src/editor/pagination/view.ts');
    const {paginationKey}=await import('/src/editor/pagination/index.ts');
    const {documentLayoutCache}=await import('/src/editor/document/layout-cache.ts');
    window.stats=()=>documentLayoutCache().stats;
    window.finished=id=>window.applicationEditor?.isEditable && applicationChapter()==='fixture.'+id &&
      applicationLayout()?.pages && !paginationKey.getState(applicationEditor.state).pending;
    window.measure={};
    for(const [obj,key] of [[Document.prototype,"warm"],[events,"create"],[desktopEditorHost,"prepareDraft"],[PaginationView.prototype,"compileChapter"]]){
      const original=obj[key];
      obj[key]=async function(...args){
        const start=performance.now(), record=window.measure;
        try{return await original.apply(this,args)}finally{record[key]=(record[key]||0)+performance.now()-start}
      }
    }
    document.getElementById("root").style.cssText="height:100vh;display:flex;flex-direction:column";
    window.mountApplication();
  `);
  await until("finished(1)");
  const idle = async label => {
    app.getAppMetrics();
    await new Promise(resolve => setTimeout(resolve, 800));
    const renderer = app.getAppMetrics().find(p => p.pid === win.webContents.getOSProcessId());
    console.log(label, JSON.stringify({workingSetKiB: renderer.memory.workingSetSize, cpu: renderer.cpu.percentCPUUsage}));
  };
  await idle("Initial chapter");
  const before=await execute("return JSON.stringify(applicationEditor.getJSON())");
  assert.ok(await execute(`
    const editor=applicationEditor;
    const previous=editor.state.doc;
    if(editor.commands.setHeading({level:1}) || editor.commands.toggleHeading({level:1})) return false;
    editor.commands.insertContentAt(1,"X");
    return previous.eq(editor.state.doc) && editor.view.dom.querySelector("h1")?.contentEditable==="false";
  `));
  for (const chapter of [2,1,2,1]) {
    const result=await execute(`
      window.measure={};
      const start=performance.now(), hits=stats().hits;
      const tab=document.querySelectorAll("[data-chapter-tabs] > div > button:first-child")[${chapter}-1];
      if (tab) tab.click(); else navigate('/document/fixture/${chapter}');
      while(!finished(${chapter}) && performance.now()-start<8000) await new Promise(requestAnimationFrame);
      return {chapter:${chapter}, ready:!!finished(${chapter}),...measure,total:performance.now()-start,cacheHits:stats().hits-hits};
    `);
    console.log("Chapter timing (ms)",JSON.stringify(result));
    assert.ok(result.ready);
  }
  assert.equal(await execute("return JSON.stringify(applicationEditor.getJSON())"),before);
  await idle("After four chapter switches");
  await capture("chapter-tabs");
  assert.ok(await execute(`
    const editor=applicationEditor, doc=editor.state.doc;
    const pasted=editor.view.pasteHTML("<h1>Inserted heading</h1><p>Body</p>");
    const nodes=editor.getJSON().content;
    return pasted && nodes.filter(node=>node.attrs?.level===1).length===1 &&
      nodes.some(node=>node.type==="heading" && node.attrs.level===2 && node.content?.[0].text==="Inserted heading") &&
      doc.firstChild.eq(editor.state.doc.firstChild);
  `),"Pasted H1 becomes H2");
  await execute("applicationEditor.commands.undo()");
  assert.equal(await execute('return document.querySelectorAll("[data-chapter-tabs] > div").length'),2);
  await execute('document.querySelector("[data-chapter-tabs] [aria-current]").nextElementSibling.click()');
  await until('finished(2) && document.querySelectorAll("[data-chapter-tabs] > div").length===1');
  await execute('window.retained=applicationEditor; await window.config.set({editor:{chapterTabs:false}})');
  await until('!document.querySelector("[data-chapter-tabs]")');
  assert.ok(await execute("return retained===applicationEditor"));
  await execute("navigate('/document/fixture/attachment')");
  await until("finished('attachment')");
  assert.ok(await execute(`
    const editor=applicationEditor;
    return !editor.getJSON().content.some(node=>node.type==='heading') && !!editor.view.dom.querySelector('p[data-placeholder]');
  `));
  await execute(`
    const editor=applicationEditor;
    editor.commands.focus("start");
    editor.commands.insertContent("#");
    editor.view.someProp("handleTextInput",fn=>fn(editor.view,2,2," ",()=>editor.state.tr.insertText(" ")));
  `);
  await until('applicationEditor.state.doc.firstChild.attrs.level===1');
  await execute(`
    const editor=applicationEditor;
    editor.commands.insertContent("Survey");
    editor.commands.focus("end");
    const {editFormula}=await import('/src/editor/extensions/math/request.ts');
    editFormula(editor,{mode:"inline",latex:""});
  `);
  await until('document.querySelector(".formula-dialog math-field")?.shadowRoot');
  await execute("await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame)");
  await capture("formula");
  await execute(`
    const groups=Array.from(document.querySelectorAll(".formula-dialog [role=group] [aria-pressed]"));
    for(const group of groups){
      group.click();
      await new Promise(requestAnimationFrame);
      if(group.getAttribute("aria-pressed")!=="true" || document.querySelector(".formula-dialog .katex-error")) throw Error("Invalid palette: "+group.textContent);
    }
    groups[0].click();
  `);
  await execute('document.querySelector(".formula-dialog [aria-label=π]").click()');
  await until('document.querySelector(".formula-preview .katex")?.textContent.includes("π")');
  await execute(`
    const buttons=Array.from(document.querySelectorAll(".formula-dialog button"));
    buttons.find(button=>button.textContent==="LaTeX").click();
  `);
  await until('document.querySelector(".formula-dialog textarea")?.value.includes("pi")');
  await execute(`
    const input=document.querySelector(".formula-dialog textarea");
    window.fillFormula=value=>{
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,"value").set.call(input,value);
      input.dispatchEvent(new Event("input",{bubbles:true}));
    };
    fillFormula("{");
  `);
  await until('document.querySelector(".formula-dialog [aria-keyshortcuts]").disabled');
  await execute('fillFormula("x^2")');
  await until('!document.querySelector(".formula-dialog [aria-keyshortcuts]").disabled');
  await execute('document.querySelector(".formula-dialog textarea").dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",ctrlKey:true,bubbles:true,cancelable:true}))');
  await until('!document.querySelector(".formula-dialog") && document.querySelector("#page [data-math-inline]")');
  assert.ok(await execute('applicationEditor.commands.undo();return !JSON.stringify(applicationEditor.getJSON()).includes("mathInline")'));
  await execute(`
    const {editFormula}=await import('/src/editor/extensions/math/request.ts');
    window.originalFormulaSource=JSON.stringify(applicationEditor.getJSON());
    editFormula(applicationEditor,{mode:"block",latex:"x^2"});
  `);
  await until('document.querySelector(".formula-dialog math-field")?.shadowRoot');
  win.webContents.sendInputEvent({type:"keyDown",keyCode:"Escape"});
  win.webContents.sendInputEvent({type:"keyUp",keyCode:"Escape"});
  await until('!document.querySelector(".formula-dialog")');
  assert.ok(await execute("return originalFormulaSource===JSON.stringify(applicationEditor.getJSON())"));
  await execute(`
    const {UserContext}=await import('/src/context/user-context.tsx');
    const {AcademicProgressNotice}=await import('/src/components/cloud/academic-progress-notice.tsx');
    const el=document.createElement("div");
    el.id="academic-test";
    document.body.append(el);
    const render=renderTestSection(el);
    const user={academic_progress:{status:"in_progress",active_phases:[{
      name:"Seminar",attempt:{status:"scheduled",number:2,schedule:{
        starts_at:"2027-01-13T09:00:00+07:00",timezone:"Asia/Jakarta",location:"Room A"
      }}
    }]}};
    function show(value){
      render(UserContext.Provider,{value:{user:value,refresh:async()=>show({academic_progress:{status:"completed",active_phases:[]}})}},AcademicProgressNotice);
    }
    show(user);
    window.hideProgress=()=>show(false);
  `);
  await until('document.querySelector("#academic-test").textContent.includes("09:00 WIB")');
  await execute('document.querySelector("#academic-test button").click()');
  await until('!document.querySelector("#academic-test").textContent.includes("Seminar") && document.querySelector("#academic-test button")');
  await execute("hideProgress()");
  await until('!document.querySelector("#academic-test").textContent');
  console.log("PASS chapter switches, appendix hint, heading rule, math keyboard input and progress refresh");
};

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  process.env.HIGHTEX_CHAPTER_TABS = "1";
  require("./editor-pagination.cjs");
}
