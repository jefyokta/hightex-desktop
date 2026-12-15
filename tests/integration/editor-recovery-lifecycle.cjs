// Reuse the isolated real editor/close IPC host; no PDF or historical suites.
// env -u ELECTRON_RUN_AS_NODE ./node_modules/.bin/electron tests/integration/editor-close-ui.cjs --recovery-lifecycle-only --no-screenshots
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { unzipSync, strFromU8, strToU8, zipSync } = require("fflate");

exports.run = async ({
  execute,
  until,
  open,
  profile,
  currentWindow,
  setChoice,
  setSavePath,
  counters,
}) => {
  const id = "recovery-lifecycle",
    file = path.join(profile, "recovery-lifecycle.hightex");
  const report = {
    scope:
      "Actual editor + EditorFlushSlave + main close guard + source-file reread; synthetic two-chapter archive",
    cycles: [],
  };
  const save = () =>
    fs.writeFileSync(
      path.join(profile, "recovery-lifecycle.json"),
      JSON.stringify(report, null, 2),
    );
  const state = () =>
    execute(
      `return {saving:window.saveState(),document:await window.db.documents.get('${id}'),source:window.currentEditor.getJSON(),recoveries:(await window.db.documents.toArray()).filter(doc=>doc.recovery?.sourceDocumentId==='${id}').map(doc=>({id:doc.id,title:doc.title,branchName:doc.branchName,revision:doc.recovery.revision})),chapters:await window.db.chapters.where('id').startsWith('${id}.').sortBy('id'),errors:window.fixtureErrors}`,
    );
  const second = async () => {
    await execute(`window.navigate('/document/${id}/2')`);
    await until(
      () =>
        execute(
          `return window.currentEditor?.isEditable&&window.boundChapter?.getId()==='${id}.2'`,
        ),
      "empty chapter ready",
    );
  };
  const edit = async (marker) => {
    await execute(
      `window.currentEditor.commands.insertContentAt(window.currentEditor.state.doc.content.size-1,${JSON.stringify(marker)});const {Storage}=await import('/src/editor/storage/index.ts');await Storage.instance.waitForDocument('${id}')`,
    );
  };
  console.log("Recovery lifecycle artifacts:", profile);
  try {
    await open(id);
    setSavePath(file);
    await execute(
      `window.dispatchEvent(new KeyboardEvent('keydown',{key:'s',metaKey:true,bubbles:true,cancelable:true}))`,
    );
    await until(
      () =>
        execute(
          `return window.saveState().path===${JSON.stringify(file)}&&!window.saveState().saving&&!window.saveState().modified`,
        ),
      "initial file save",
    );
    const original = fs.readFileSync(file);
    report.saved = await state();
    save();
    for (let cycle = 0; cycle < 2; cycle++) {
      await second();
      const before = await state(),
        beforeCounters = counters();
      setChoice(1);
      const closing = currentWindow();
      closing.close();
      await until(() => closing.isDestroyed(), "navigation-only close");
      await open(id, file);
      const after = await state();
      report.cycles.push({
        cycle,
        before,
        after,
        prompts: counters().prompts - beforeCounters.prompts,
      });
      save();
      assert.deepEqual(
        fs.readFileSync(file),
        original,
        "Reopening may not overwrite the source file",
      );
    }
    assert.equal(
      report.cycles.at(-1).after.recoveries.length,
      0,
      "Navigation and close without edits must not create recovery branches",
    );
    assert.ok(
      report.cycles.every((cycle) => cycle.prompts === 0),
      "Navigation alone must not produce an unsaved-changes close prompt",
    );
    await second();
    const originalChapter = await execute(
      `return (await window.db.chapters.get('${id}.2')).content`,
    );
    await edit("INTENTIONAL_UNDO");
    await execute(
      `window.currentEditor.commands.undo();const {Storage}=await import('/src/editor/storage/index.ts');await Storage.instance.waitForDocument('${id}')`,
    );
    await until(
      () => execute(`return !window.saveState().modified`),
      "undo clean status",
    );
    report.undo = await state();
    save();
    assert.deepEqual(
      report.undo.chapters.find((chapter) => chapter.id === id + ".2").content,
      originalChapter,
      "Undo must restore the raw stored source",
    );
    const beforeUndoClose = counters();
    const undoWindow = currentWindow();
    undoWindow.close();
    await until(() => undoWindow.isDestroyed(), "undone editor close");
    assert.equal(
      counters().prompts,
      beforeUndoClose.prompts,
      "Undo back to initial content closes cleanly",
    );
    await open(id, file);
    assert.equal((await state()).recoveries.length, 0);

    await second();
    await edit("CRASH_RECOVERY");
    currentWindow().destroy();
    await open(id, file);
    report.forcedWindowLoss = await state();
    save();
    assert.equal(
      report.forcedWindowLoss.recoveries.length,
      0,
      "Autosaved edits remain in IndexedDB without a recovery branch",
    );
    assert.ok(
      JSON.stringify(
        report.forcedWindowLoss.chapters.find(
          (chapter) => chapter.id === id + ".2",
        )?.content,
      ).includes("CRASH_RECOVERY"),
      "The draft survives forced window loss in its original IndexedDB document",
    );
    await execute(
      `await window.db.documents.update('${id}',{title:'LOCAL_DRAFT_KEEP'});`,
    );
    await second();
    await edit("SECOND_CRASH_DRAFT");
    currentWindow().destroy();
    await open(id, file);
    report.reopenedDraft = await state();
    save();
    assert.equal(report.reopenedDraft.recoveries.length, 0);
    assert.equal(report.reopenedDraft.document.title, "LOCAL_DRAFT_KEEP");
    assert.ok(
      JSON.stringify(report.reopenedDraft.chapters).includes("SECOND_CRASH_DRAFT"),
    );
    assert.deepEqual(fs.readFileSync(file), original);

    setChoice(1);
    const closing = currentWindow();
    closing.close();
    await until(
      () => closing.isDestroyed(),
      "clean close before external file replacement",
    );
    const external = unzipSync(original),
      manifest = JSON.parse(strFromU8(external["manifest.json"]));
    manifest.document.title.id = "EXTERNAL_FILE_TITLE";
    external["manifest.json"] = strToU8(JSON.stringify(manifest));
    external["files/chapters/1.json"] = strToU8(
      JSON.stringify([
        {
          type: "paragraph",
          content: [{ type: "text", text: "EXTERNAL_FILE_CONTENT" }],
        },
      ]),
    );
    const externalBytes = Buffer.from(zipSync(external));
    fs.writeFileSync(file, externalBytes);
    await open(id, file);
    report.externalFile = await state();
    save();
    assert.equal(
      report.externalFile.recoveries.length,
      0,
      "An external file change does not create a recovery branch",
    );
    assert.notEqual(report.externalFile.document.title, "EXTERNAL_FILE_TITLE");
    assert.equal(
      JSON.stringify(report.externalFile.chapters).includes(
        "EXTERNAL_FILE_CONTENT",
      ),
      false,
      "Opening continues from IndexedDB rather than importing the changed file",
    );
    assert.deepEqual(fs.readFileSync(file), externalBytes);
    await edit("SAVED_AFTER_EXTERNAL");
    await execute(
      `window.dispatchEvent(new KeyboardEvent('keydown',{key:'s',metaKey:true,bubbles:true,cancelable:true}))`,
    );
    await until(
      () =>
        execute(
          `return !window.saveState().saving&&!window.saveState().modified`,
        ),
      "save after external file replacement",
    );
    const finalWindow = currentWindow();
    finalWindow.close();
    await until(() => finalWindow.isDestroyed(), "saved editor close");
    await open(id, file);
    report.final = await state();
    assert.ok(
      JSON.stringify(report.final.source).includes("SAVED_AFTER_EXTERNAL"),
    );
    assert.equal(report.final.recoveries.length, 0);
    assert.deepEqual(report.final.errors, []);
    assert.equal(
      report.undo.saving.modified,
      false,
      "Undo restores the visible clean status too",
    );
    report.complete = true;
    save();
    console.log("PASS recovery lifecycle:", profile);
  } catch (error) {
    report.failure = error.stack;
    report.diagnostic = await state().catch((cause) => ({
      error: cause.message,
    }));
    save();
    throw error;
  }
};
