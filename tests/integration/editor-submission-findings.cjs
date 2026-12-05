// Exact target navigation in the real application editor, including stale-source refusal.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
exports.run = async ({ execute, until, win, artifacts }) => {
  const report = { complete: false, checks: [], failure: undefined };
  const save = () =>
    fs.writeFileSync(
      path.join(artifacts, "submission-findings.json"),
      JSON.stringify(report, null, 2),
    );
  const check = (value) => {
    report.checks.push(value);
    save();
  };
  try {
    await execute(`
      await waitSaved();window.editor.sourceFile=async()=>undefined;window.application={isDev:false};
      window.hightex.categories=async()=>[{id:1,name:'Thesis',variant:'thesis',chapters:[{chapter:'1',title:'Introduction'},{chapter:'2',title:'Methods'}]}];
      await db.chapters.put({id:'fixture.2',content:[{type:'paragraph',content:[{type:'text',text:'Kalimat,tanpa spasi.'}]}]});
      const {Exporter}=await import('/src/utils/htx/exporter.ts');const {readSnapshot}=await import('/src/review/snapshot-reader.ts');
      const {createArchiveScanSnapshot}=await import('/src/scanner/snapshot.ts');const {runScan}=await import('/node_modules/@hightex/scanner/dist/index.js');
      const {archiveDiagnosticForEditor,archiveScannerOffsets,checkedChapterRevisions,submissionFindingRoute}=await import('/src/review/submission-check-navigation.ts');
      const {Storage}=await import('/src/editor/storage/index.ts');window.findingStorage=Storage;
      const bytes=(await new Exporter('fixture').buildExport()).buffer,snapshot=await readSnapshot(bytes,{kind:'local',filename:'check.hightex'});
      const report=await runScan(createArchiveScanSnapshot(snapshot,(await hightex.categories())[0]));
      const rawDiagnostic=report.diagnostics.find(item=>item.chapterId==='fixture.2'&&item.pluginId==='punctuation');
      window.findingDiagnostic=rawDiagnostic&&archiveDiagnosticForEditor(rawDiagnostic,archiveScannerOffsets(snapshot,(await hightex.categories())[0]));
      if(!findingDiagnostic)throw Error('Fixture scanner did not find punctuation');
      window.findingRoute=submissionFindingRoute('fixture',findingDiagnostic,await checkedChapterRevisions(snapshot));
      window.findingOriginal=JSON.stringify(await db.chapters.orderBy('id').toArray());
      window.mountApplication(findingRoute);
    `);
    await until(
      `applicationEditor?.isEditable&&applicationChapter()==='fixture.2'&&applicationEditor.state.selection.from!==applicationEditor.state.selection.to`,
      20000,
    );
    const selected = await execute(
      `const {resolveDiagnosticTarget}=await import('/node_modules/@hightex/scanner/dist/index.js');const target=resolveDiagnosticTarget(applicationEditor.state.doc,findingDiagnostic);return{actual:{from:applicationEditor.state.selection.from,to:applicationEditor.state.selection.to},expected:target&&{from:target.from,to:target.to},text:applicationEditor.state.doc.textBetween(applicationEditor.state.selection.from,applicationEditor.state.selection.to)}`,
    );
    assert.ok(selected.expected);
    assert.equal(selected.actual.from, selected.expected.from);
    assert.equal(selected.actual.to, selected.expected.to);
    await execute(`await findingStorage.instance.waitForDocument('fixture')`);
    assert.equal(
      await execute(
        `return JSON.stringify(await db.chapters.orderBy('id').toArray())===findingOriginal`,
      ),
      true,
    );
    check(
      "Actual checked archive scanner target opens chapter2 and selects exactly the resolved punctuation range; chapter storage remains unchanged",
    );
    await execute(
      `window.retainedFindingEditor=applicationEditor;applicationEditor.commands.setTextSelection(2);const url=new URL(findingRoute,'https://fixture.test');url.searchParams.set('request',crypto.randomUUID());window.navigate(url.pathname+url.search)`,
    );
    await until(
      `applicationEditor.state.selection.from!==applicationEditor.state.selection.to`,
    );
    assert.equal(
      await execute(`return retainedFindingEditor===applicationEditor`),
      true,
    );
    check(
      "A repeated request within the same chapter reselects the finding without rebuilding the live editor",
    );
    await execute(
      `applicationEditor.commands.setTextSelection(2);applicationEditor.commands.insertContent('changed');await findingStorage.instance.waitForDocument('fixture');applicationEditor.commands.setTextSelection(3);window.changedFindingSource=JSON.stringify(applicationEditor.getJSON());const url=new URL(findingRoute,'https://fixture.test');url.searchParams.set('request',crypto.randomUUID());window.navigate(url.pathname+url.search)`,
    );
    await execute(
      `await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));await new Promise(resolve=>setTimeout(resolve,250))`,
    );
    assert.equal(
      await execute(`return applicationEditor.state.selection.from`),
      3,
    );
    assert.equal(
      await execute(`return applicationEditor.state.selection.to`),
      3,
    );
    assert.equal(
      await execute(
        `return JSON.stringify(applicationEditor.getJSON())===changedFindingSource`,
      ),
      true,
    );
    assert.deepEqual(await execute(`return window.errors`), []);
    check(
      "A checked chapter hash mismatch refuses stale selection and preserves the user edit and caret",
    );
    fs.writeFileSync(
      path.join(artifacts, "submission-finding-editor.png"),
      (await win.webContents.capturePage()).toPNG(),
    );
    report.complete = true;
    save();
    console.log("PASS submission finding navigation; artifacts:", artifacts);
  } catch (error) {
    report.failure = error.message;
    save();
    fs.writeFileSync(
      path.join(artifacts, "submission-finding-failed.png"),
      (await win.webContents.capturePage()).toPNG(),
    );
    throw error;
  }
};
