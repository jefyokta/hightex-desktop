// New navigation lifecycle cases only; no historical pagination/PDF scenarios.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
exports.run = async ({ execute, until, win, artifacts }) => {
  const report = { complete: false, checks: [], failure: undefined };
  const save = () =>
    fs.writeFileSync(
      path.join(artifacts, "finding-cancellation.json"),
      JSON.stringify(report, null, 2),
    );
  const check = (value) => {
    report.checks.push(value);
    save();
  };
  const settle = () =>
    execute(
      `await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));await new Promise(resolve=>setTimeout(resolve,100))`,
    );
  try {
    await execute(`
      await waitSaved();window.editor.sourceFile=async()=>undefined;window.application={isDev:false};
      window.hightex.categories=async()=>[{id:1,name:'Thesis',variant:'thesis',chapters:[{chapter:'1',title:'Introduction'},{chapter:'2',title:'Methods'}]}];
      const raw=[{type:'paragraph',content:[{type:'text',text:'Kalimat,tanpa spasi.'}]}];
      await db.chapters.put({id:'fixture.2',content:raw});window.findingRaw=JSON.stringify(raw);
      const {Exporter}=await import('/src/utils/htx/exporter.ts');const {readSnapshot}=await import('/src/review/snapshot-reader.ts');
      const {createArchiveScanSnapshot}=await import('/src/scanner/snapshot.ts');const {runScan}=await import('/node_modules/@hightex/scanner/dist/index.js');
      const {archiveDiagnosticForEditor,archiveScannerOffsets,checkedChapterRevisions,submissionFindingRoute}=await import('/src/review/submission-check-navigation.ts');
      const snapshot=await readSnapshot((await new Exporter('fixture').buildExport()).buffer,{kind:'local',filename:'fixture.hightex'});
      const category=(await hightex.categories())[0],scan=await runScan(createArchiveScanSnapshot(snapshot,category));
      window.findingA=archiveDiagnosticForEditor(scan.diagnostics.find(item=>item.chapterId==='fixture.2'&&item.pluginId==='punctuation'),archiveScannerOffsets(snapshot,category));
      window.findingB={...findingA,range:{from:0,to:3}};const revisions=await checkedChapterRevisions(snapshot);
      window.requestFinding=which=>navigate(submissionFindingRoute('fixture',which==='A'?findingA:findingB,revisions));
      window.findingSourceBefore=JSON.stringify(await db.chapters.orderBy('id').toArray());
      window.mountApplication('/document/fixture/2');
    `);
    await until(
      `applicationEditor?.isEditable&&applicationChapter()==='fixture.2'`,
      20000,
    );
    await execute(`
      const {paginationKey}=await import('/src/editor/pagination/index.ts');window.findingReady=()=>!paginationKey.getState(applicationEditor.state).pending;
      window.findingHashMode='hold';window.heldFindingHashes=[];window.nativeFindingDigest=crypto.subtle.digest.bind(crypto.subtle);
      crypto.subtle.digest=(algorithm,input)=>{
        if(new TextDecoder().decode(input)===findingRaw){
          if(findingHashMode==='fail')return Promise.reject(Error('Fixture diagnostic hash failure'));
          if(findingHashMode==='hold')return new Promise((resolve,reject)=>heldFindingHashes.push(()=>nativeFindingDigest(algorithm,input).then(resolve,reject)));
        }
        return nativeFindingDigest(algorithm,input);
      };
    `);
    await until(`findingReady()`);
    await settle();
    await execute(
      `applicationEditor.commands.setTextSelection(3);window.findingEditorInstance=applicationEditor;requestFinding('A')`,
    );
    await until(`heldFindingHashes.length===1`);
    await execute(
      `document.dispatchEvent(new WheelEvent('wheel',{deltaY:1}));heldFindingHashes.shift()()`,
    );
    await settle();
    assert.equal(
      await execute(`return applicationEditor.state.selection.from`),
      3,
    );
    assert.equal(
      await execute(`return applicationEditor.state.selection.to`),
      3,
    );
    assert.deepEqual(await execute(`return window.errors`), []);
    check(
      "User wheel intent cancels a held source check without moving the unchanged caret or emitting an error",
    );

    await execute(`requestFinding('A')`);
    await until(`heldFindingHashes.length===1`);
    await execute(`requestFinding('B')`);
    await until(`heldFindingHashes.length===2`);
    await execute(`heldFindingHashes[1]()`);
    await until(
      `applicationEditor.state.selection.from!==applicationEditor.state.selection.to`,
    );
    const expected = await execute(
      `const {resolveDiagnosticTarget}=await import('/node_modules/@hightex/scanner/dist/index.js');const target=resolveDiagnosticTarget(applicationEditor.state.doc,findingB);return{from:target.from,to:target.to}`,
    );
    await execute(`heldFindingHashes[0]();heldFindingHashes=[]`);
    await settle();
    assert.deepEqual(
      await execute(
        `return{from:applicationEditor.state.selection.from,to:applicationEditor.state.selection.to}`,
      ),
      expected,
    );
    assert.equal(
      await execute(`return applicationEditor===findingEditorInstance`),
      true,
    );
    assert.equal(
      await execute(
        `return JSON.stringify(await db.chapters.orderBy('id').toArray())===findingSourceBefore`,
      ),
      true,
    );
    assert.deepEqual(await execute(`return window.errors`), []);
    check(
      "A newer same-chapter finding wins when hashes finish out of order; the live editor and stored source stay intact",
    );

    await execute(`
      const {ShouldReport}=await import('/src/exception/should-report.ts');window.navigationReports=[];window.automaticReports=0;
      hightex.reportError=async()=>{automaticReports++};
      window.addEventListener('unhandledrejection',event=>{
        if(event.reason instanceof ShouldReport){navigationReports.push({message:String(event.reason),cause:event.reason.cause?.message,description:event.reason.description,action:!!event.reason.action});event.preventDefault()}
      });
      window.findingHashMode='fail';requestFinding('A');
    `);
    await until(`navigationReports.length===1`);
    const failure = await execute(`return navigationReports[0]`);
    assert.equal(failure.cause, "Fixture diagnostic hash failure");
    assert.ok(
      failure.description.includes(
        "Navigating fixture.2 diagnostic punctuation/",
      ),
    );
    assert.equal(failure.action, true);
    assert.deepEqual(await execute(`return window.errors`), [failure.message]);
    assert.equal(await execute(`return automaticReports`), 0);
    assert.equal(
      await execute(
        `return JSON.stringify(await db.chapters.orderBy('id').toArray())===findingSourceBefore`,
      ),
      true,
    );
    check(
      "Unexpected hash failure reaches ShouldReport with its cause and diagnostic context, offering a report action without submitting one",
    );
    await execute(`crypto.subtle.digest=nativeFindingDigest`);
    fs.writeFileSync(
      path.join(artifacts, "finding-cancellation-editor.png"),
      (await win.webContents.capturePage()).toPNG(),
    );
    report.complete = true;
    save();
    console.log("PASS finding navigation cancellation; artifacts:", artifacts);
  } catch (error) {
    report.failure = error.message;
    save();
    fs.writeFileSync(
      path.join(artifacts, "finding-cancellation-failed.png"),
      (await win.webContents.capturePage()).toPNG(),
    );
    throw error;
  }
};
