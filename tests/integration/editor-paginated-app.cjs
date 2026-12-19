// Real application, scroller and zoom, using the isolated editor-pagination host.
const ready = "probe.state()?.result && !probe.state().pending && !probe.state().layout.error";

async function mount({ execute, until }) {
  await execute(`
    window.application = {isDev:false};
    window.editor.sourceFile = async () => undefined;
    document.getElementById('root').style.cssText = 'display:flex;height:100vh;overflow:hidden';
    window.mountApplication();
  `);
  await until("window.applicationEditor?.isEditable && applicationChapter()==='fixture.1' && applicationLayout().pages>1");
  await execute(`
    const {paginationKey} = await import('/src/editor/pagination/state.ts');
    const e = applicationEditor;
    const port = e.view.dom.closest('#main-scroll');
    port.dispatchEvent(new WheelEvent('wheel', {bubbles:true}));
    await document.fonts.ready;
    window.probe = {
      e, port, state: () => paginationKey.getState(e.state),
      frames: async () => {await new Promise(requestAnimationFrame); await new Promise(requestAnimationFrame)},
      isolate: () => e.view.dispatch(nativeEditor.closeHistory(e.state.tr)),
      saved: async () => JSON.stringify((await db.chapters.get('fixture.1')).content) ===
        JSON.stringify(e.state.doc.eq(probe.original) ? probe.stored : e.getJSON().content),
      point() {
        const {head,anchor} = e.state.selection;
        const {top,bottom} = e.view.coordsAtPos(head);
        return {head,anchor,top,bottom,scroll:port.scrollTop,focus:e.view.hasFocus(),
          limit:port.getBoundingClientRect().bottom,
          scale:new DOMMatrix(getComputedStyle(e.view.dom.closest('[data-editor-canvas]')).transform).a,
          ceiling:port.querySelector('.writing-tools')?.getBoundingClientRect().bottom ?? 0};
      },
    };
  `);
  await until(ready);
  await execute(`
    probe.original = probe.e.state.doc;
    probe.stored = (await db.chapters.get('fixture.1')).content;
  `);
}

module.exports = { mount, ready };
