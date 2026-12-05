// Bounded actual editor -> canonical -> native PDF check for generated foreword content.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { PDFDocument } = require("pdf-lib");
const { measureContent, compareContent } = require("./editor-pdf-geometry.cjs");
const { verifyPDFMarkers } = require("./editor-pdf-equivalence.cjs");

exports.run = async ({ execute, until, win, artifacts, editorPDFTest }) => {
  const report = {};
  const save = () =>
    fs.writeFileSync(
      path.join(artifacts, "foreword.json"),
      JSON.stringify(report, null, 2),
    );
  console.log("Foreword artifacts:", artifacts);
  try {
    await execute(`
      await waitSaved();window.editor.sourceFile=async()=>undefined;window.application={isDev:false};
      await db.documents.update('fixture',{config:{statementDate:new Date('2026-12-02T00:00:00Z')}});
      await db.chapters.put({id:'fixture.foreword',content:[
        {type:'heading',attrs:{level:1,id:'foreword-title'},content:[{type:'text',text:'KATA PENGANTAR'}]},
        ...Array.from({length:8},(_,i)=>p('EQW'+String(i).padStart(3,'0')+' '+sentence.repeat(4)))]});
      window.mountApplication('/document/fixture/foreword');
    `);
    await until(
      `applicationEditor?.isEditable&&applicationChapter()==='fixture.foreword'&&applicationLayout()?.pages&&!applicationLayout().error&&document.querySelector('#page [data-section-composition]')?.textContent.includes('Yang Membuat Pernyataan,')`,
    );
    await until(`!document.querySelector('[data-editor-pdf-export]').disabled`);
    report.editor = await execute(`
      const {Storage}=await import('/src/editor/storage/index.ts');
      await Storage.instance.waitForDocument('fixture');
      window.forewordBefore={chapters:JSON.stringify(await db.chapters.toArray()),source:JSON.stringify(applicationEditor.getJSON()),selection:JSON.stringify(applicationEditor.state.selection.toJSON()),history:JSON.stringify(historyDepth(applicationEditor))};
      const {paginationKey}=await import('/src/editor/pagination/state.ts');
      const {paginationGeometry}=await import('/src/editor/pagination/options.ts');
      const paper=applicationEditor.view.dom.closest('.page'),state=paginationKey.getState(applicationEditor.state);
      window.forewordGeometry=paginationGeometry(state.options,'introduction');
      window.forewordMeasure=${measureContent.toString()};
      window.forewordLive=forewordMeasure([{root:paper.querySelector('[data-section-composition]'),paper}],forewordGeometry);
      const signature=paper.querySelector('.foreword-signature');
      const shell=paper.querySelector('[data-section-composition]');
      return {pages:state.layout.pages,headings:paper.querySelectorAll('h1').length,date:paper.textContent.includes('02 Desember 2026'),
        legacyPageBreak:shell.classList.contains('page-break'),shellBorderTop:getComputedStyle(shell).borderTopWidth,
        signatureBorder:getComputedStyle(signature).borderBottomWidth,authorAlign:getComputedStyle(signature.querySelector('h4')).textAlign,
        author:paper.textContent.includes('Writer'),nim:paper.textContent.includes('NIM.001'),sourceHasSignature:applicationEditor.state.doc.textContent.includes('Yang Membuat Pernyataan,')};
    `);
    assert.ok(
      report.editor.pages >= 2,
      "Exercise the signature following a multipage body",
    );
    assert.equal(report.editor.headings, 1);
    assert.equal(report.editor.date, true);
    assert.equal(report.editor.author, true);
    assert.equal(report.editor.nim, true);
    assert.equal(report.editor.sourceHasSignature, false);
    assert.equal(report.editor.signatureBorder, "0px");
    assert.equal(report.editor.authorAlign, "right");
    save();
    assert.equal(
      report.editor.legacyPageBreak,
      false,
      "A legacy page-break marker must not become the composition shell",
    );
    assert.equal(
      report.editor.shellBorderTop,
      "0px",
      "No dashed page-break border above the foreword H1",
    );
    if (process.env.HIGHTEX_FOREWORD_SHELL_ONLY) {
      report.integrity = await execute(`return {
        chapters:forewordBefore.chapters===JSON.stringify(await db.chapters.toArray()),
        source:forewordBefore.source===JSON.stringify(applicationEditor.getJSON()),errors};`);
      assert.equal(report.integrity.chapters, true);
      assert.equal(report.integrity.source, true);
      assert.deepEqual(report.integrity.errors, []);
      await execute(
        `await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame)`,
      );
      fs.writeFileSync(
        path.join(artifacts, "foreword-shell.png"),
        (await win.webContents.capturePage()).toPNG(),
      );
      report.complete = true;
      save();
      console.log("PASS foreword shell:", artifacts);
      return;
    }
    const captures = await execute(`
      const {captureDocumentPDF}=await import('/src/document-export/capture.ts');
      const task=new AbortController(),timer=setTimeout(()=>task.abort(Error('Foreword capture deadline')),30000);
      const result={};
      try {
        window.forewordSnapshot=await captureDocumentPDF(applicationEditor,task.signal,engine=>engine.events.on('rendered',()=>{
          const section=engine.sections.find(item=>item.id==='foreword');
          const page=engine.documentPages[section.firstPage-1],paper=page.projection.context;
          result.canonical=forewordMeasure([{root:paper.querySelector('[data-section-composition]'),paper}],forewordGeometry);
        }));
        const cold=await captureDocumentPDF('fixture',task.signal);
        result.sameBreaks=JSON.stringify(cold.sections)===JSON.stringify(forewordSnapshot.sections);
        result.sameProjection=JSON.stringify(cold.projection)===JSON.stringify(forewordSnapshot.projection);
        result.samePresentation=JSON.stringify(cold.presentation)===JSON.stringify(forewordSnapshot.presentation);
        result.sameSource=cold.sourceHash===forewordSnapshot.sourceHash;
        result.live=forewordLive;result.section=forewordSnapshot.sections.find(item=>item.id==='foreword');
        return result;
      } finally {clearTimeout(timer)}
    `);
    report.canonical = compareContent(captures.live, captures.canonical, 0);
    for (const key of [
      "sameBreaks",
      "sameProjection",
      "samePresentation",
      "sameSource",
    ])
      assert.equal(captures[key], true, key);
    report.context = { section: captures.section, exact: true };
    let printed = false;
    editorPDFTest.inspectPrint(async (printWindow) => {
      if (printed) return;
      const measurement = await printWindow.webContents
        .executeJavaScript(`(async()=>{
        const snapshot=await window.editorPDFExperimental.init(new URL(location.href).searchParams.get('request'));
        const section=snapshot.sections.find(item=>item.id==='foreword'),view=snapshot.projection.views[section.firstPage-1];
        const paper=document.querySelector('[data-print-context="'+view.context+'"] [data-section-context]');
        return (${measureContent.toString()})([{root:paper.querySelector('[data-section-composition]'),paper}],snapshot.projection.contexts[view.context]);
      })()`);
      report.printDOM = compareContent(captures.live, measurement, 0);
      printed = true;
    });
    editorPDFTest.connect(win.webContents.getURL());
    await execute(
      `await window.editorPDFExperimental.export(forewordSnapshot,crypto.randomUUID())`,
    );
    assert.equal(printed, true);
    const file = editorPDFTest.outputs.at(-1),
      pdf = await PDFDocument.load(fs.readFileSync(file));
    const text = execFileSync("pdftotext", ["-layout", file, "-"], {
      encoding: "utf8",
    }).split("\f");
    const section = captures.section;
    const foreword = text
      .slice(section.firstPage - 1, section.firstPage - 1 + section.pages)
      .join("\n");
    for (const value of [
      "Yang Membuat Pernyataan,",
      "02 Desember 2026",
      "WRITER",
      "NIM.001",
      ...Array.from(
        { length: 8 },
        (_, i) => "EQW" + String(i).padStart(3, "0"),
      ),
    ])
      assert.equal(
        foreword.split(value).length - 1,
        1,
        "Native foreword content: " + value,
      );
    report.native = {
      pages: pdf.getPageCount(),
      sectionPages: section.pages,
      markers: verifyPDFMarkers(
        file,
        captures.live.words.map((word) => ({
          ...word,
          page: section.firstPage + word.page - 1,
        })),
      ),
    };
    report.integrity = await execute(`return {
      chapters:forewordBefore.chapters===JSON.stringify(await db.chapters.toArray()),
      source:forewordBefore.source===JSON.stringify(applicationEditor.getJSON()),
      selection:forewordBefore.selection===JSON.stringify(applicationEditor.state.selection.toJSON()),
      history:forewordBefore.history===JSON.stringify(historyDepth(applicationEditor)),errors};`);
    for (const key of ["chapters", "source", "selection", "history"])
      assert.equal(report.integrity[key], true, key);
    assert.deepEqual(report.integrity.errors, []);
    fs.copyFileSync(file, path.join(artifacts, "foreword.pdf"));
    report.complete = true;
    save();
    console.log("PASS foreword composition:", artifacts);
  } catch (error) {
    report.failure = error.stack;
    save();
    throw error;
  }
};
