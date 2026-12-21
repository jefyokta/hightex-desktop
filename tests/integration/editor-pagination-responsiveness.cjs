// Run with HIGHTEX_PAGINATION_RESPONSIVENESS=1 on the isolated editor-pagination host.
const assert = require("node:assert/strict");
const { mount } = require("./editor-paginated-app.cjs");

exports.run = async ({ execute, until, editorPDFTest }) => {
  await execute(`
    await waitSaved();
    const heading = text => ({type:'heading',attrs:{level:1},content:[{type:'text',text}]});
    const body = count => Array.from({length:count},(_,i)=>p('Paragraf '+i+'. '+sentence.repeat(2)));
    await db.chapters.bulkPut([
      {id:'fixture.1',content:[heading('Introduction'),...body(205),makeTable(60),
        {type:'imageFigure',attrs:{id:'ui-image'},content:[{type:'image',attrs:{src:'fixture-image',width:240}},
          {type:'figcaption',content:[{type:'text',text:'Gambar penelitian'}]}]},...body(205)]},
      {id:'fixture.2',content:[heading('Methods'),...body(90)]}
    ]);
    const {paginationKey} = await import('/src/editor/pagination/state.ts');
    const {DocumentNumberingView} = await import('/src/editor/pagination/document-numbering-view.ts');
    const {EditorSectionRenderer} = await import('/src/document-engine/renderers/editor.ts');
    const {captureDocumentPDF} = await import('/src/document-export/capture.ts');
    window.ui = {tasks:[], frames:[], activity:[], sections:[], captureDocumentPDF,
      state:()=>paginationKey.getState(applicationEditor.state)};
    const observer = new PerformanceObserver(list => {
      for(const task of list.getEntries()) ui.tasks.push({start:task.startTime,ms:task.duration});
    });
    observer.observe({type:'longtask'});
    const tick = () => {ui.frames.push(performance.now());requestAnimationFrame(tick)};
    requestAnimationFrame(tick);
    const refresh=DocumentNumberingView.prototype.refresh;
    DocumentNumberingView.prototype.refresh=async function(...args) {
      const start=performance.now();
      try {return await refresh.apply(this,args)}
      finally {ui.activity.push({start,end:performance.now(),name:'number '+(window.applicationEditor && applicationChapter())})}
    };
    const {SectionLayoutCache}=await import('/src/document-engine/layout/layout-cache.ts');
    const count=SectionLayoutCache.prototype.pageCount;
    ui.counts=[];
    SectionLayoutCache.prototype.pageCount=function(identity) {
      const pages=count.call(this,identity);
      ui.counts.push({id:identity.sectionId,pages});
      return pages;
    };
    const render=EditorSectionRenderer.prototype.render;
    EditorSectionRenderer.prototype.render=function(section,...args) {
      ui.sections.push(section.id);
      return render.call(this,section,...args);
    };
    ui.open=performance.now();
  `);
  await mount({execute, until});
  await execute("ui.activity.push({name:'open',start:ui.open,end:performance.now()})");
  const ready = "ui.state().result && !ui.state().pending && ui.state().numbering?.labels && !ui.state().numbering.pending";
  await until(ready);
  const first = await execute(`
    const {e}=probe;
    e.commands.setTextSelection(20);
    ui.begin=performance.now();
    e.commands.insertContent("z");
    ui.doc=e.state.doc;
    ui.selection=e.state.selection;
    requestAnimationFrame(()=>requestAnimationFrame(()=>ui.input=performance.now()-ui.begin));
    return ui.state().layout.pages;
  `);
  assert.ok(first > 20);
  await until("!ui.state().pending && ui.state().result");
  await execute("ui.activity.push({name:'edit',start:ui.begin,end:performance.now()})");
  await until(ready);
  await execute(`
    await waitSaved();
    if (probe.e.state.doc !== ui.doc || !probe.e.state.selection.eq(ui.selection) || !await probe.saved())
      throw Error("Numbering changed the editor");
    ui.first=ui.state().numbering.labels;
    // Removing the outgoing chapter must not rebuild its content first.
    ui.addedNodes=0;
    ui.outgoing=new MutationObserver(records=>{
      for (const record of records) ui.addedNodes+=record.addedNodes.length;
    });
    ui.outgoing.observe(probe.e.view.dom,{childList:true});
    ui.begin=performance.now();
    navigate('/document/fixture/2');
  `);
  await until("window.applicationEditor?.isEditable && applicationChapter()==='fixture.2' && ui.state().result && !ui.state().pending");
  await execute("ui.activity.push({name:'switch',start:ui.begin,end:performance.now()})");
  const outgoing = await execute(`
    ui.outgoing.disconnect();
    return {destroyed:probe.e.isDestroyed,addedNodes:ui.addedNodes};
  `);
  assert.deepEqual(outgoing, {destroyed:true,addedNodes:0}, "Outgoing chapter was rebuilt during navigation");
  await until(ready);
  const result = await execute(`
    const sections=ui.sections.splice(0);
    const second=ui.state().numbering.labels;
    const {documentLayoutCache}=await import('/src/editor/document/layout-cache.ts');
    documentLayoutCache().clear();
    const capture=async name=>{
      const start=performance.now();
      let rendered;
      const snapshot=await ui.captureDocumentPDF(applicationEditor,new AbortController().signal,engine=>{
        engine.events.on("rendered",()=>{rendered=performance.now()});
      });
      ui.activity.push({name:name+' layout',start,end:rendered},
        {name:name+' serialize',start:rendered,end:performance.now()});
      const {sections,projection,presentation}=snapshot;
      return {sections,projection,presentation};
    };
    const cold=await capture('cold');
    await probe.frames();
    const warm=await capture('warm');
    await probe.frames();
    const profile=ui.activity.map(({name,start,end})=>{
      const gaps=ui.frames.flatMap((t,i)=>i && t>=start && ui.frames[i-1]<=end?[t-ui.frames[i-1]]:[]);
      return {name,ms:Math.round(end-start),maxFrameGap:Math.round(Math.max(0,...gaps)),
        longTasks:ui.tasks.filter(t=>t.start>=start && t.start<end).map(t=>t.ms)};
    });
    if (JSON.stringify(cold.projection)!==JSON.stringify(warm.projection))
      throw Error("Cold and warm page placement or links differ");
    if (JSON.stringify(cold.presentation)!==JSON.stringify(warm.presentation))
      throw Error("Cold and warm content geometry differs");
    return {profile,sections,counts:ui.counts,input:ui.input,first:ui.first,second,exported:cold.sections,warm:warm.sections,errors};
  `);
  console.log("Pagination UI", JSON.stringify({profile:result.profile,input:result.input,sections:result.sections,counts:result.counts}));
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.exported,result.warm);
  assert.deepEqual(result.sections, [], "Live body labels must not assemble document sections");
  assert.deepEqual(result.counts.slice(-2), [
    {id:"fixture.1",pages:result.first.length},
    {id:"fixture.2",pages:result.second.length},
  ]);
  assert.deepEqual(result.first, result.exported.find(s=>s.id==="1").labels);
  assert.deepEqual(result.second, result.exported.find(s=>s.id==="2").labels);
  assert.equal(result.second[0],String(result.first.length+1));

  // Cancel from the event loop between document composition and packaging.
  const cancelled = await execute(`
    const controller=new AbortController();
    const reason=new DOMException('Cancelled capture','AbortError');
    const {doc,selection}=applicationEditor.state;
    const roots=()=>document.querySelectorAll('.editor-pdf-pages,[data-section-viewport]').length;
    const before=roots();
    try {
      await ui.captureDocumentPDF(applicationEditor,controller.signal,engine=>{
        engine.events.on('rendered',()=>setTimeout(()=>controller.abort(reason),0));
      });
      return false;
    } catch (error) {
      return error===reason && roots()===before && applicationEditor.state.doc===doc &&
        selection.eq(applicationEditor.state.selection);
    }
  `);
  assert.ok(cancelled, "Cancellation must release the capture and preserve the editor");

  if (editorPDFTest) {
    const { readFileSync } = require("node:fs");
    const { PDFDocument } = require("pdf-lib");
    const { pdfWordPages } = require("./editor-pdf-equivalence.cjs");
    const { annotations } = require("./editor-native-batches.cjs");
    editorPDFTest.connect(await execute("return location.href"));
    const print = async () => {
      const previous = editorPDFTest.outputs.length;
      const pages = await execute(`
        const snapshot=await ui.captureDocumentPDF(applicationEditor,new AbortController().signal);
        const {sourceHash,sections,projection,presentation}=snapshot;
        const layout=JSON.stringify({sourceHash,sections,projection,presentation});
        if (ui.layout && ui.layout!==layout) throw Error("Layout changed after navigation");
        ui.layout=layout;
        await window.editorPDFExperimental.export(snapshot,crypto.randomUUID());
        return snapshot.pages;
      `);
      assert.equal(editorPDFTest.outputs.length, previous + 1);
      const file = editorPDFTest.outputs.at(-1);
      const words = pdfWordPages(file);
      assert.equal(words.length, pages);
      return { words, links: annotations(await PDFDocument.load(readFileSync(file))) };
    };
    const visit = async (chapter) => {
      await execute(`navigate('/document/fixture/${chapter}')`);
      await until(`window.applicationEditor?.isEditable && applicationChapter()==='fixture.${chapter}' && (${ready})`);
    };
    const stored = () => execute("return JSON.stringify(await db.chapters.toArray())");
    const before = await stored();
    const second = await print();
    await visit("1");
    const first = await print();
    assert.deepEqual(first.links, second.links);
    assert.equal(first.words.length, second.words.length);
    first.words.forEach((page, index) => assert.ok(page === second.words[index], "PDF differs on page " + (index + 1)));
    await visit("2");
    assert.ok(await stored() === before, "Navigation or capture wrote to chapter storage");
    console.log("PASS native navigation", { pages: first.words.length,
      words: first.words.join("").match(/<word\b/g)?.length, links: first.links.flat().length });
  }

  // Replacing an earlier chapter must discard its count without touching the open one.
  await execute(`
    ui.sections.length=0;
    ui.counts.length=0;
    ui.activeDoc=applicationEditor.state.doc;
    ui.activeSelection=applicationEditor.state.selection;
    const row=await db.chapters.get('fixture.1');
    row.content=[row.content[0],p('Short first chapter.')];
    await db.chapters.put(row);
  `);
  await until(`(${ready}) && ui.state().numbering.labels[0]==='2'`);
  const after = await execute(`
    const labels=ui.state().numbering.labels;
    const skipped=ui.sections.length===0;
    const missed=ui.counts.some(item=>item.id==='fixture.1' && item.pages===undefined);
    const snapshot=await ui.captureDocumentPDF(applicationEditor,new AbortController().signal);
    return {labels,skipped,missed,errors,expected:snapshot.sections.find(s=>s.id==='2').labels,
      intact:ui.activeDoc===applicationEditor.state.doc && ui.activeSelection.eq(applicationEditor.state.selection)};
  `);
  assert.deepEqual(after.errors, []);
  assert.ok(after.missed && after.skipped && after.intact);
  assert.deepEqual(after.labels,after.expected);
  console.log("PASS body numbering, cached and fresh counts, navigation, selection and storage");
};
