// HIGHTEX_NUMBERING_RETRY=1 with the isolated editor-pagination.cjs host.
const assert = require("node:assert/strict");

const ready = "layoutReady() && pageState().numbering?.labels && !pageState().numbering.pending";

exports.run = async ({ execute, until }) => {
  await execute(`
    await document.fonts.ready;
    const {paginationKey} = await import('/src/editor/pagination/state.ts');
    window.pageState = () => paginationKey.getState(editor.state);
    // The real toolbar sits outside the scrolling chapter. Keep its slot out of flow here too.
    const css = document.createElement('style');
    css.textContent = '[data-pagination-status]{position:fixed;top:0}';
    document.head.append(css);
    editor.commands.configureEditorPagination({documentNumbering:true});
    setPages(true);
  `);
  await until(ready);
  await execute(`
    const {paginationKey} = await import('/src/editor/pagination/state.ts');
    const {DocumentRenderSession} = await import('/src/document-export/document-render.ts');
    const {EditorPDFStateError} = await import('/src/exception/editor-pdf-state-error.ts');
    const {PaginationView} = await import('/src/editor/pagination/view.ts');
    window.retryTest = {
      renders: 0, compiles: 0, fail: true,
      sheets: [...document.querySelectorAll('.editor-pagination-sheet')],
      labels: pageState().numbering.labels,
    };
    const render = DocumentRenderSession.prototype.chapterLabels;
    DocumentRenderSession.prototype.chapterLabels = async function(signal, ...args) {
      retryTest.renders++;
      if (retryTest.fail) {
        retryTest.fail = false;
        throw new EditorPDFStateError('Numbering unavailable');
      }
      if (retryTest.hold) {
        retryTest.hold = false;
        retryTest.signal = signal;
        await new Promise(resolve => retryTest.release = resolve);
        // Even if a renderer finishes after cancellation, these labels must never appear.
        return undefined;
      }
      return render.call(this, signal, ...args);
    };
    const compile = PaginationView.prototype.compileLayout;
    PaginationView.prototype.compileLayout = function(...args) {
      retryTest.compiles++;
      return compile.apply(this, args);
    };
    retryTest.refresh = () => editor.view.dispatch(
      editor.state.tr.setMeta(paginationKey, {numbering: {pending: true}})
    );
    retryTest.refresh();
  `);
  await until("layoutReady() && pageState().numbering?.error");
  const failed = await execute(`
    await waitSaved();
    const state = pageState();
    editor.commands.setTextSelection(editor.state.doc.content.size - 3);
    window.scrollTo(0, 650);
    const saved = await db.chapters.get('fixture.1');
    Object.assign(retryTest, {
      state, saved: JSON.stringify(saved), doc: editor.state.doc,
      selection: editor.state.selection, history: historyDepth(),
      compiles: 0, minPages: state.layout.pages, disabled: false, stale: false,
    });
    editor.on('transaction', () => {
      const current = pageState();
      retryTest.disabled ||= !current.enabled;
      retryTest.stale ||= current.numbering?.excluded === true;
      retryTest.minPages = Math.min(retryTest.minPages, current.layout.pages);
    });
    return {pages: state.layout.pages, scroll: scrollY, error: state.numbering.error};
  `);
  assert.equal(failed.error, "Numbering unavailable");
  assert.ok(failed.pages > 1 && failed.scroll > 0);
  await until("document.querySelector('[data-editor-layout-status=error]')");
  await execute("document.querySelector('[data-pagination-status]').click()");
  await until("document.querySelector('[data-pagination-retry]')");
  await execute("document.querySelector('[data-pagination-retry]').click()");
  await until(ready);
  const after = await execute(`
    const t = retryTest, s = pageState();
    return {
      disabled:t.disabled, minPages:t.minPages, compiles:t.compiles, renders:t.renders,
      layout:s.layout===t.state.layout, result:!!s.result && s.result===t.state.result,
      options:s.options===t.state.options, decorations:s.decorations===t.state.decorations,
      sheets:t.sheets.length===s.layout.pages && t.sheets.every(sheet => sheet.isConnected),
      labels:[...document.querySelectorAll('.editor-pagination-number')].map(node => node.textContent),
      scroll:scrollY, doc:editor.state.doc===t.doc,
      selection:t.selection.eq(editor.state.selection), history:historyDepth(),
      stored:JSON.stringify(await db.chapters.get('fixture.1'))===t.saved,
      reports:feedbackTest.reports.length, errors
    };
  `);
  console.log("Numbering retry", { failed, after });
  assert.deepEqual(after, {
    disabled:false, minPages:failed.pages, compiles:0, renders:2,
    layout:true, result:true, options:true, decorations:true,
    sheets:true, labels:await execute("return retryTest.labels"),
    scroll:failed.scroll, doc:true, selection:true,
    history:await execute("return retryTest.history"), stored:true, reports:0, errors:[],
  });

  const startRetry = async () => {
    await execute("retryTest.fail = true; retryTest.refresh()");
    await until("pageState().numbering?.error");
    const attempts = await execute(`
      retryTest.hold = true;
      retryTest.release = undefined;
      return [editor.commands.retryEditorPagination(), editor.commands.retryEditorPagination()];
    `);
    assert.deepEqual(attempts, [true, false]);
    await until("retryTest.release");
  };

  await startRetry();
  await execute(`
    closeHistory();
    editor.commands.insertContent('Retry edit');
    retryTest.release();
    await waitSaved();
  `);
  await until(ready);
  assert.equal(await execute("return retryTest.signal.aborted && !retryTest.stale"), true);
  assert.equal(await execute("return editor.state.doc.textContent.includes('Retry edit')"), true);
  await execute("editor.commands.undo(); await waitSaved()");
  await until(ready);
  assert.equal(await execute("return editor.state.doc.eq(retryTest.doc)"), true);
  assert.equal(await execute("return editor.commands.retryEditorPagination()"), false);

  // A failed local layout still needs a fresh chapter compilation.
  await execute("failLayout(); retryTest.compiles = 0");
  assert.equal(await execute("return editor.commands.retryEditorPagination()"), true);
  await until(ready);
  assert.equal(await execute("return retryTest.compiles > 0 && !layout().error"), true);
  assert.equal(await execute("return editor.state.doc.eq(retryTest.doc)"), true);

  await startRetry();
  await execute(`
    const {Document} = await import('/src/editor/document/index.ts');
    const next = Document.instance.chapters.find(chapter => chapter.getChapter() === 'abstract');
    if (!next) throw Error('Missing second chapter');
    retryTest.previous = editor;
    mountChapterFixture(next);
  `);
  await until("window.ready && retryTest.previous.isDestroyed && editor !== retryTest.previous");
  await execute("retryTest.release(); await new Promise(requestAnimationFrame)");
  assert.equal(await execute("return retryTest.signal.aborted && !retryTest.stale"), true);
  // The isolated editor uses local numbering until explicitly configured.
  await execute("setPages(true)");
  await until("layoutReady() && !layout().error");
  assert.equal(await execute(`
    const numbers = document.querySelectorAll('.editor-pagination-number');
    return numbers.length === layout().pages && !editor.commands.retryEditorPagination();
  `), true);
  await execute("setPages(false)");
  assert.equal(await execute("return editor.commands.retryEditorPagination()"), false);
  assert.equal(await execute("return pageState().enabled"), false);
  assert.equal(await execute("return feedbackTest.reports.length"), 0);
  assert.deepEqual(await execute("return errors"), []);
  console.log("PASS numbering retry, duplicate click, edit, undo, chapter switch and disposal");
};
