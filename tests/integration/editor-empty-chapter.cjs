// Bounded synthetic source: cold/active empty chapters, authored blanks, and a final figure.
// env -u ELECTRON_RUN_AS_NODE ./node_modules/.bin/electron tests/integration/editor-empty-chapter.cjs
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { PDFDocument } = require("pdf-lib");
const { measureContent, compareContent } = require("./editor-pdf-geometry.cjs");
const { verifyPDFMarkers } = require("./editor-pdf-equivalence.cjs");

exports.run = async ({ execute, until, win, artifacts, editorPDFTest }) => {
  const report = {
    contexts: [],
    scope:
      "Synthetic empty/heading-only/authored-blank/final-figure chapters; actual editor navigation and one native PDF.",
  };
  const save = () =>
    fs.writeFileSync(
      path.join(artifacts, "empty-chapter.json"),
      JSON.stringify(report, null, 2),
    );
  console.log("Empty chapter artifacts:", artifacts);
  try {
    await execute(`
      await waitSaved();window.editor.sourceFile=async()=>undefined;window.application={isDev:false};
      const category={id:1,name:'Fixture',variant:'thesis',chapters:[
        {chapter:'1',title:'Introduction'}, {chapter:'2',title:'EQE002 EMPTYCHAPTER'},
        {chapter:'3',title:'HEADINGONLY'}, {chapter:'4',title:'AUTHOREDBLANKS'},
        {chapter:'5',title:'FINALFIGURE'}]};
      window.hightex.categories=async()=>structuredClone([category]);
      const heading=(id,text)=>({type:'heading',attrs:{level:1,id},content:[{type:'text',text}]});
      await db.chapters.bulkPut([
        {id:'fixture.1',content:[heading('first-title','Introduction'),p('EQE001 '+sentence.repeat(8))]},
        {id:'fixture.2',content:[]},
        {id:'fixture.3',content:[heading('heading-only','HEADINGONLY')]},
        {id:'fixture.4',content:[heading('blank-title','AUTHOREDBLANKS'),{type:'paragraph',attrs:{id:'authored-empty-one'}},{type:'paragraph',attrs:{id:'authored-empty-two'}}]},
        {id:'fixture.5',content:[heading('figure-title','FINALFIGURE'),p('EQE005 '+sentence.repeat(6)),
          {type:'imageFigure',attrs:{id:'final-figure'},content:[
            {type:'image',attrs:{id:'final-image',src:'fixture-image',width:200}},
            {type:'figcaption',attrs:{id:'final-caption'},content:[{type:'text',text:'EQF005 Final image caption'}]}]}]}
      ]);
      const {captureDocumentPDF}=await import('/src/document-export/capture.ts');
      const {paginationKey}=await import('/src/editor/pagination/state.ts');
      const {paginationGeometry}=await import('/src/editor/pagination/options.ts');
      const {paginationSection}=await import('/src/editor/pagination/section-context.ts');
      const {Storage}=await import('/src/editor/storage/index.ts');
      window.emptyChapterTest={capture:captureDocumentPDF,key:paginationKey,geometry:paginationGeometry,group:paginationSection,Storage};
      window.emptyChapterState=()=>applicationEditor&&!applicationEditor.isDestroyed&&paginationKey.getState(applicationEditor.state);
      window.mountApplication('/document/fixture/1');
    `);
    const ready = async (id) =>
      until(
        `applicationEditor?.isEditable&&applicationChapter()==='fixture.${id}'&&emptyChapterState()?.result&&!emptyChapterState().pending&&emptyChapterState().numbering&&!emptyChapterState().numbering.pending`,
        30000,
      );
    await ready("1");
    report.baseline = await execute(`
      await emptyChapterTest.Storage.instance.waitForDocument('fixture');
      window.emptyChapterStored=JSON.stringify(await db.chapters.orderBy('id').toArray());
      window.emptyChapterCold=await emptyChapterTest.capture('fixture',new AbortController().signal);
      return {pages:emptyChapterCold.pages,sections:emptyChapterCold.sections,sourceHash:emptyChapterCold.sourceHash};
    `);
    save();
    for (const id of ["2", "3", "4", "5", "2"]) {
      await execute(`window.navigate('/document/fixture/${id}')`);
      await ready(id);
      const context = await execute(`
        const e=applicationEditor,t=emptyChapterTest;
        const before={source:JSON.stringify(e.getJSON()),selection:JSON.stringify(e.state.selection.toJSON()),history:JSON.stringify(historyDepth(e))};
        const paper=e.view.dom.closest('.page'),geometry=t.geometry(emptyChapterState().options,t.group(paper));
        const live=(${measureContent.toString()})([{root:e.view.dom,paper},...Array.from(paper.querySelectorAll('.editor-pagination-furniture'),root=>({root,paper}))],geometry);
        const task=new AbortController(),timer=setTimeout(()=>task.abort(Error('Empty chapter capture deadline')),30000);
        let canonical;
        try {
          window.emptyChapterActive=await t.capture(e,task.signal,engine=>engine.events.on('rendered',()=>{
            const section=engine.sections.find(item=>item.id==='${id}');
            const root=engine.documentPages[section.firstPage-1].projection.context;
            canonical=(${measureContent.toString()})([{root,paper:root}],geometry);
          }));
          const a=emptyChapterActive,b=emptyChapterCold;
          window.emptyChapterLastLive=live;
          return {id:'${id}',sameSource:a.sourceHash===b.sourceHash,
            sameSections:JSON.stringify(a.sections)===JSON.stringify(b.sections),
            sameProjection:JSON.stringify(a.projection)===JSON.stringify(b.projection),
            samePresentation:JSON.stringify(a.presentation)===JSON.stringify(b.presentation),
            stored:emptyChapterStored===JSON.stringify(await db.chapters.orderBy('id').toArray()),
            source:before.source===JSON.stringify(e.getJSON()),selection:before.selection===JSON.stringify(e.state.selection.toJSON()),
            history:before.history===JSON.stringify(historyDepth(e)),live,canonical,
            nodes:e.getJSON().content.map(node=>({type:node.type,id:node.attrs?.id})),errors};
        }finally{clearTimeout(timer)}
      `);
      report.contexts.push(context);
      save();
      for (const key of [
        "sameSource",
        "sameSections",
        "sameProjection",
        "samePresentation",
        "stored",
        "source",
        "selection",
        "history",
      ])
        assert.equal(context[key], true, id + ": " + key);
      assert.deepEqual(context.errors, []);
      context.geometry = compareContent(context.live, context.canonical, 0);
      if (id === "4")
        assert.deepEqual(
          context.nodes.map((node) => node.id),
          ["blank-title", "authored-empty-one", "authored-empty-two"],
        );
      if (id === "2" || id === "3")
        assert.deepEqual(
          context.nodes.map((node) => node.type),
          ["heading", "paragraph"],
        );
      if (id === "5")
        assert.deepEqual(
          context.nodes.map((node) => node.type),
          ["heading", "paragraph", "imageFigure", "paragraph"],
        );
      save();
    }
    editorPDFTest.connect(win.webContents.getURL());
    let inspected = false;
    editorPDFTest.inspectPrint(async (printWindow) => {
      if (inspected) return;
      const actual = await printWindow.webContents
        .executeJavaScript(`(async()=>{
        const snapshot=await window.editorPDFExperimental.init(new URL(location.href).searchParams.get('request'));
        const section=snapshot.sections.find(item=>item.id==='2'),view=snapshot.projection.views[section.firstPage-1];
        const root=document.querySelector('[data-print-context="'+view.context+'"] [data-section-context]');
        return (${measureContent.toString()})([{root,paper:root}],snapshot.projection.contexts[view.context]);
      })()`);
      report.printDOM = compareContent(report.contexts.at(-1).live, actual, 0);
      inspected = true;
    });
    await execute(
      "await window.editorPDFExperimental.export(emptyChapterActive,crypto.randomUUID())",
    );
    assert.equal(inspected, true);
    const file = editorPDFTest.outputs.at(-1),
      pdf = await PDFDocument.load(fs.readFileSync(file));
    const text = execFileSync("pdftotext", ["-layout", file, "-"], {
      encoding: "utf8",
    }).split("\f");
    for (const [id, marker] of [
      ["1", "EQE001"],
      ["2", "EQE002 EMPTYCHAPTER"],
      ["3", "HEADINGONLY"],
      ["4", "AUTHOREDBLANKS"],
      ["5", "EQE005"],
      ["5", "EQF005"],
    ]) {
      const section = report.baseline.sections.find((item) => item.id === id);
      assert.ok(
        text
          .slice(section.firstPage - 1, section.firstPage - 1 + section.pages)
          .join("\n")
          .includes(marker),
        "Native source marker: " + marker,
      );
    }
    const markers = report.contexts.slice(0, -1).flatMap((context) => {
      const section = report.baseline.sections.find(
        (item) => item.id === context.id,
      );
      return context.live.words.map((word) => ({
        ...word,
        page: section.firstPage + word.page - 1,
      }));
    });
    assert.ok(
      markers.length >= 3,
      "Native word-position proof must contain empty-heading and final-figure markers",
    );
    report.native = {
      pages: pdf.getPageCount(),
      markers: verifyPDFMarkers(file, markers),
    };
    assert.equal(report.native.pages, report.baseline.pages);
    report.final = await execute(
      `return {stored:emptyChapterStored===JSON.stringify(await db.chapters.orderBy('id').toArray()),errors}`,
    );
    assert.equal(report.final.stored, true);
    assert.deepEqual(report.final.errors, []);
    fs.copyFileSync(file, path.join(artifacts, "empty-chapter.pdf"));
    report.complete = true;
    save();
    console.log("PASS empty chapter source and capture:", artifacts);
  } catch (error) {
    report.failure = error.stack;
    save();
    throw error;
  } finally {
    editorPDFTest.inspectPrint(undefined);
  }
};

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  process.env.HIGHTEX_EDITOR_PDF_PIPELINE = "1";
  process.env.HIGHTEX_EMPTY_CHAPTER = "1";
  require("./editor-pagination.cjs");
}
