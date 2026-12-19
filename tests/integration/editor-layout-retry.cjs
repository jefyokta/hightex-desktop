// HIGHTEX_LAYOUT_RETRY=1 with the isolated editor-pagination.cjs host.
const assert = require("node:assert/strict");

const failed = "layoutReady() && layout().error";
const ready = "layoutReady() && !layout().error && recovery.state().result";

exports.run = async ({ execute, until }) => {
  await execute(`
    const {PaginationView} = await import('/src/editor/pagination/view.ts');
    const {paginationKey} = await import('/src/editor/pagination/state.ts');
    const {EditorPDFStateError} = await import('/src/exception/editor-pdf-state-error.ts');
    const {waitForEditorExport} = await import('/src/document-export/source/editor-readiness.ts');
    // Match the application toolbar, which is outside the scrolling document.
    const style = document.createElement('style');
    style.textContent = '[data-pagination-status]{position:fixed;top:0}';
    document.head.append(style);
    window.recovery = {
      state: () => paginationKey.getState(editor.state),
      capture: () => waitForEditorExport(editor, AbortSignal.timeout(8000)),
      stop: false,
      hold: false,
      page: editor.view.dom.closest('.page'),
      overlays() {
        return [...this.page.querySelectorAll('.editor-pagination-furniture, .editor-pagination-number, .editor-pagination-boundary')];
      },
    };
    const compile = PaginationView.prototype.compileChapter;
    PaginationView.prototype.compileChapter = async function(...args) {
      if (recovery.hold) {
        recovery.hold = false;
        recovery.signal = args.at(-1);
        await new Promise(resolve => recovery.release = resolve);
      }
      if (recovery.stop) throw new EditorPDFStateError('Layout unavailable');
      return compile.apply(this, args);
    };
    await document.fonts.ready;
    setPages(false);
    editor.commands.setContent({type:'doc',content:[
      editor.getJSON().content[0], p(sentence.repeat(90)), makeTable(70), p('End of chapter')
    ]});
    await waitSaved();
    setPages(true);
  `);
  await until(ready);
  const before = await execute(`
    const r = recovery;
    r.sheets = [...r.page.querySelectorAll('.editor-pagination-sheet')];
    r.overlayCount = r.overlays().length;
    r.stop = true;
    const cut = layout().breaks.find(item => item.kind === 'line');
    editor.commands.setTextSelection(cut.from + 10);
    closeHistory();
    editor.commands.insertContent('x');
    window.scrollTo(0, editor.view.coordsAtPos(editor.state.selection.head).top + scrollY - 300);
    r.selection = editor.state.selection;
    r.decorations = r.state().decorations;
    r.doc = editor.state.doc;
    return {pages: r.sheets.length, scroll:scrollY, history:historyDepth(),
      top:editor.view.coordsAtPos(r.selection.head).top,
      headers:r.page.querySelectorAll('.editor-pagination-furniture').length};
  `);
  assert.ok(before.pages > 2 && before.headers > 0 && before.scroll > 0);
  await until(failed);
  const during = await execute(`
    await waitSaved();
    const r = recovery;
    let rejection;
    try { await r.capture() } catch (error) { rejection = error.message }
    return {
      pages:layout().pages, sheets:r.sheets.every(sheet => sheet.isConnected),
      overlaysHidden:r.overlays().length === r.overlayCount &&
        r.overlays().every(node => getComputedStyle(node).visibility === 'hidden'),
      provisional:!r.state().result, rejection, scroll:scrollY, history:historyDepth(),
      top:editor.view.coordsAtPos(r.selection.head).top,
      decorations:r.state().decorations === r.decorations,
      source:r.doc === editor.state.doc, selection:r.selection.eq(editor.state.selection),
      saved:JSON.stringify((await db.chapters.get('fixture.1')).content) === JSON.stringify(editor.getJSON().content)
    };
  `);
  console.log("Layout failure", {before, during});
  assert.deepEqual(during, {
    pages:before.pages, sheets:true, overlaysHidden:true, provisional:true,
    rejection:"Layout unavailable", scroll:before.scroll, history:before.history,
    top:before.top, decorations:true, source:true, selection:true, saved:true,
  });

  // Let the actual toolbar initiate a retry and hold publication until the export is waiting.
  await until("document.querySelector('[data-editor-layout-status=error]')");
  await execute("document.querySelector('[data-pagination-status]').click()");
  await until("document.querySelector('[data-pagination-retry]')");
  await execute(`
    recovery.stop = false;
    recovery.hold = true;
    document.querySelector('[data-pagination-retry]').click();
  `);
  await until("recovery.release");
  const retry = await execute(`
    const r = recovery;
    r.captureTask = r.capture().then(
      result => { r.captured = result },
      error => { r.captureError = error.message }
    );
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
    return {pending:r.state().pending, duplicate:editor.commands.retryEditorPagination(),
      waiting:!r.captured && !r.captureError, sheets:r.sheets.every(node => node.isConnected),
      result:!!r.state().result};
  `);
  assert.deepEqual(retry, {pending:true, duplicate:false, waiting:true, sheets:true, result:false});
  assert.equal(await execute(`
    const r = recovery;
    r.release();
    await r.captureTask;
    return r.captured?.plan === layout() && r.captured.source === r.doc &&
      !!r.state().result && !layout().error && !r.state().error && !r.state().diagnostic &&
      r.selection.eq(editor.state.selection) &&
      r.overlays().length > 0 && r.overlays().every(node => getComputedStyle(node).visibility === 'visible');
  `), true);

  // A later edit must cancel a slow retry and be the only revision published.
  await execute("recovery.stop = true; closeHistory(); editor.commands.insertContent('y')");
  await until(failed);
  await execute(`
    recovery.release = undefined;
    recovery.hold = true;
    editor.commands.retryEditorPagination();
  `);
  await until("recovery.release");
  await execute(`
    closeHistory();
    recovery.beforeLastEdit = editor.state.doc;
    editor.commands.insertContent('z');
    recovery.latest = editor.state.doc;
    recovery.stop = false;
    recovery.release();
  `);
  await until(ready);
  assert.equal(await execute(`
    await waitSaved();
    const result = await recovery.capture();
    return recovery.signal.aborted && result.source === recovery.latest &&
      editor.state.doc.textContent.includes('xyz') && result.plan === layout();
  `), true);
  await execute("editor.commands.undo(); await waitSaved()");
  await until(ready);
  assert.equal(await execute("return editor.state.doc.eq(recovery.beforeLastEdit)"), true);

  // A first failure has no prior presentation. Never restore a disabled chapter's sheets.
  await execute("setPages(false); recovery.stop = true; setPages(true)");
  await until(failed);
  assert.equal(await execute(`
    return !recovery.page.querySelector('.editor-pagination-sheets') && !recovery.state().result &&
      !recovery.state().decorations.find().length;
  `), true);
  await execute("recovery.stop = false; editor.commands.retryEditorPagination()");
  await until(ready);
  assert.deepEqual(await execute("return {errors, reports:feedbackTest.reports.length}"), {errors:[], reports:0});
  console.log("PASS layout recovery, export readiness, cancellation, editing, undo and cold failure");
};
