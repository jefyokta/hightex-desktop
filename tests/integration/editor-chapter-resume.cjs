// Only new chapter-resume behavior; actual application Editor and native IndexedDB.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

exports.run = async ({ execute, until, win, artifacts }) => {
  const report = {
    complete: false,
    checks: [],
    errors: [],
    failure: undefined,
  };
  const save = () =>
    fs.writeFileSync(
      path.join(artifacts, "chapter-resume.json"),
      JSON.stringify(report, null, 2),
    );
  const check = (value) => {
    report.checks.push(value);
    save();
  };
  const setup = async () =>
    execute(`
    window.application={isDev:false};window.editor.sourceFile=async()=>undefined;
    const {chapterReadingPosition}=await import('/src/editor/chapter/reading-position.ts');window.reading=chapterReadingPosition;
    window.captureResumeSource=async()=>JSON.stringify({documents:await db.documents.toArray(),chapters:await db.chapters.orderBy('id').toArray(),images:(await db.images.toArray()).map(({blob,...image})=>image)});
    const {Storage}=await import('/src/editor/storage/index.ts');window.resumeStorage=Storage;
  `);
  const ready = (id) =>
    until(
      `applicationEditor?.isEditable&&applicationChapter()==='fixture.${id}'&&document.querySelector('#page')?.hidden===false`,
      20000,
    );
  try {
    await setup();
    await execute(`window.mountApplication('/document/fixture/1')`);
    await ready("1");
    await until(`reading.read('fixture')==='1'`);
    await execute(
      `await resumeStorage.instance.waitForDocument('fixture');window.resumeOriginal=await captureResumeSource();window.navigate('/document/fixture/2')`,
    );
    await ready("2");
    await until(`reading.read('fixture')==='2'`);
    await execute(`await resumeStorage.instance.waitForDocument('fixture')`);
    assert.equal(
      await execute(`return (await captureResumeSource())===resumeOriginal`),
      true,
    );
    check(
      "Actual editor records successfully initialized chapter 2 in local preference storage while authored document/chapter/image data stays unchanged",
    );
    const before = await execute(`return resumeOriginal`);
    await win.webContents.reload();
    await until(`window.ready&&window.editor`);
    await setup();
    await execute(
      `window.mountApplication('/document/fixture?origin=continue#reading')`,
    );
    await ready("2");
    const route = await execute(
      `return {pathname:applicationRoute.pathname,search:applicationRoute.search,hash:applicationRoute.hash}`,
    );
    assert.deepEqual(route, {
      pathname: "/document/fixture/2",
      search: "?origin=continue",
      hash: "#reading",
    });
    assert.equal(await execute(`return await captureResumeSource()`), before);
    await execute(
      `window.resumeRetainedEditor=applicationEditor;applicationEditor.commands.setTextSelection(2);window.navigate('/document/fixture/2?changed=1#position')`,
    );
    await until(`applicationRoute.search==='?changed=1'`);
    assert.equal(
      await execute(
        `await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);return applicationEditor===resumeRetainedEditor&&applicationEditor.state.selection.from===2`,
      ),
      true,
    );
    check(
      "Renderer reload with native localStorage/IndexedDB reopens chapter 2 from a document-only route, preserving query/hash and source data",
    );
    await execute(`window.navigate('/document/fixture/1')`);
    await ready("1");
    await until(`reading.read('fixture')==='1'`);
    await execute(`window.navigate('/document/fixture/missing')`);
    await until(`document.querySelector('[role=alert]')`);
    assert.equal(await execute(`return reading.read('fixture')`), "1");
    assert.equal(
      await execute(`return applicationRoute.pathname`),
      "/document/fixture/missing",
    );
    await execute(
      `reading.remember('fixture','removed-chapter');window.navigate('/document/fixture')`,
    );
    await ready("1");
    await until(
      `reading.read('fixture')==='1'&&applicationRoute.pathname==='/document/fixture/1'`,
    );
    check(
      "Explicit chapters override the preference; failed explicit targets remain errors without overwriting it; a missing saved chapter safely falls back only for automatic continuation",
    );
    await execute(`
      await db.chapters.bulkPut((await db.chapters.toArray()).filter(item=>item.id.startsWith('fixture.')).map(item=>({...item,id:item.id+'.snapshot'})));
      window.navigate('/document/fixture/2/snapshot');
    `);
    await ready("2.snapshot");
    assert.equal(await execute(`return reading.read('fixture')`), "1");
    await execute(`window.navigate('/document/fixture/cv')`);
    await until(`reading.read('fixture')==='cv'`);
    await execute(`window.navigate('/document/fixture')`);
    await until(
      `applicationRoute.pathname==='/document/fixture/cv'&&reading.read('fixture')==='cv'`,
    );
    check(
      "Historical snapshot navigation does not replace the authored resume target; generated CV readiness participates in the same continuation owner",
    );
    await execute(`
      window.navigate('/document/fixture/2');
    `);
    await ready("2");
    await until(`reading.read('fixture')==='2'`);
    await execute(`
      window.resumeGet=Storage.prototype.getItem;window.resumeSet=Storage.prototype.setItem;
      Storage.prototype.getItem=function(key){if(key.startsWith('hightex:reading:'))throw Error('Preference unavailable');return resumeGet.call(this,key)};
      Storage.prototype.setItem=function(key,value){if(key.startsWith('hightex:reading:'))throw Error('Preference quota');return resumeSet.call(this,key,value)};
      window.navigate('/document/fixture');
    `);
    await ready("1");
    await execute(
      `Storage.prototype.getItem=resumeGet;Storage.prototype.setItem=resumeSet`,
    );
    report.errors = await execute(`return window.errors`);
    assert.deepEqual(report.errors, []);
    check(
      "Unavailable reading preferences do not block opening the first chapter or turn optional preference writes into editor failures",
    );
    fs.writeFileSync(
      path.join(artifacts, "chapter-resume-editor.png"),
      (await win.webContents.capturePage()).toPNG(),
    );
    report.complete = true;
    save();
    console.log("PASS chapter resume; artifacts:", artifacts);
  } catch (error) {
    report.failure = error.message;
    save();
    fs.writeFileSync(
      path.join(artifacts, "chapter-resume-failed.png"),
      (await win.webContents.capturePage()).toPNG(),
    );
    throw error;
  }
};
