// HIGHTEX_PAGE_RESOURCES=1 HIGHTEX_INPUT_CDP=1 with editor-pagination.cjs.
const assert = require("node:assert/strict");
const { writeFileSync } = require("node:fs");
const path = require("node:path");
const { mount, ready } = require("./editor-paginated-app.cjs");

exports.run = async ({ execute, until, win, artifacts }) => {
  const results = {};
  win.showInactive();
  try {
    await mount({execute, until});
    await execute(`
      const { e } = probe;
      const figure = {type:'imageFigure',content:[
        {type:'image',attrs:{src:'fixture-image',width:400}},
        {type:'figcaption',content:[{type:'text',text:'Image caption'}]},
      ]};
      e.commands.setContent({type:'doc',content:[e.getJSON().content[0],
        p(sentence.repeat(46)),p('COPY-START'),figure,makeTable(8),
        p(sentence.repeat(38)+'COPY-END'),p('Reading position'),p(sentence.repeat(90)),
      ]});
      await waitSaved();
      probe.image = () => e.view.dom.querySelector('.node-image img');
      probe.locate = text => {
        let pos;
        e.state.doc.forEach((node,index) => {
          if (node.textContent.includes(text)) pos = index + 1 + node.textContent.indexOf(text);
        });
        return pos;
      };
      probe.place = async pos => {
        e.view.focus();
        e.commands.setTextSelection(pos);
        probe.isolate();
        await probe.frames();
        probe.port.scrollTop += probe.point().top - 660;
        await probe.frames();
        return probe.point();
      };
      probe.initial = e.state.doc;
    `);
    await until(ready + " && probe.image()?.naturalHeight===250");
    results.paste = await execute(`
      const {e} = probe;
      e.view.focus();
      e.commands.setTextSelection({from:probe.locate('COPY-START'),to:probe.locate('COPY-END')+8});
      const {from,to} = e.state.selection;
      const text = e.state.doc.textBetween(from,to);
      const data = new DataTransfer();
      const transfer = type => !e.view.dom.dispatchEvent(new ClipboardEvent(type,
        {clipboardData:data,bubbles:true,cancelable:true}));
      const copy = transfer('copy');
      const cut = applicationLayout().breaks.find(item=>item.kind==='line').from;
      probe.expected = e.state.doc.textBetween(0,cut) + text +
        e.state.doc.textBetween(cut,e.state.doc.content.size);
      const start = await probe.place(cut);
      const paste = transfer('paste');
      return {copy,paste,start,clean:!/data-editor-page-break|editor-pagination/.test(data.getData('text/html'))};
    `);
    await until(ready);
    Object.assign(results.paste, await execute(`
      await probe.frames();
      await waitSaved();
      const {e} = probe;
      const ids = [], images = [], tables = [];
      e.state.doc.descendants(node => {
        if(node.attrs.shouldUnique) ids.push(node.attrs.id);
        if(node.type.name==='image') images.push([node.attrs.src,node.attrs.width]);
        if(node.type.name==='table') tables.push(node.childCount);
      });
      const doc = e.state.doc;
      return {content:doc.textContent===probe.expected,ids:ids.every(Boolean)&&new Set(ids).size===ids.length,images,tables,
        markers:doc.textContent.split('COPY-END').length-1,
        after:probe.point(),saved:await probe.saved(),errors};
    `));
    await execute("probe.isolate(); probe.e.commands.undo()");
    await until(ready);
    results.undo = await execute(`
      await waitSaved();
      return {same:probe.e.state.doc.eq(probe.initial), saved:await probe.saved(), point:probe.point()};
    `);

    await execute(`
      const {e} = probe;
      probe.stable = e.state.doc;
      probe.history = historyDepth(e);
      probe.swap = async () => {
        const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="620"><rect width="400" height="620" fill="#234"/></svg>';
        await db.images.update('fixture-image',{blob:new Blob([svg],{type:'image/svg+xml'})});
      };
      probe.finish = async () => {
        await probe.frames();
        await waitSaved();
        return {point:probe.point(),same:probe.stable===e.state.doc, saved:await probe.saved(),
          history:JSON.stringify(historyDepth(e))===JSON.stringify(probe.history),errors};
      };
    `);
    const before = await execute(`
      const start = await probe.place(probe.locate('Reading position'));
      probe.plan = probe.state().result;
      await probe.swap();
      return start;
    `);
    await until(ready + " && probe.plan!==probe.state().result && probe.image().naturalHeight===620");
    results.image = {before, ...await execute("return probe.finish()")};

    await execute(`
      const style = document.createElement('style');
      style.textContent = '.tiptap p {font-family:"Delayed Pagination",monospace!important}';
      document.head.append(style);
      await probe.frames();
    `);
    const fallback = await execute(`
      const start = await probe.place(probe.locate('Reading position'));
      probe.plan = probe.state().result;
      document.fonts.addEventListener('loadingdone', () => {
        probe.loaded = probe.point();
      }, {once:true});
      const face = new FontFace('Delayed Pagination','url("/delayed-font.woff2")');
      document.fonts.add(face);
      probe.font = document.fonts.load('12pt "Delayed Pagination"');
      return start;
    `);
    await until("document.fonts.status==='loading' && probe.state().pending");
    await execute("await probe.font; await document.fonts.ready");
    await until(ready + " && probe.plan!==probe.state().result");
    results.font = {before:fallback,...await execute("return probe.finish()")};
    results.ratio = await execute("return devicePixelRatio");
    results.loaded = await execute("return probe.loaded");
    const { paste, undo } = results;
    assert.ok(paste.copy && paste.paste && paste.clean && paste.ids && paste.saved && paste.content);
    assert.deepEqual(paste.errors, []);
    assert.deepEqual(paste.tables,[8,8]);
    assert.deepEqual(paste.images,[["fixture-image",400],["fixture-image",400]]);
    assert.equal(paste.markers,2);
    assert.ok(undo.same && undo.saved);
    assert.equal(undo.point.head, paste.start.head);
    const verifyPosition = (start, end) => {
      console.log("Caret Y", start.top, end.top, "delta", end.top - start.top);
      assert.ok(end.focus && end.top >= end.ceiling && end.bottom <= end.limit);
      const ratio = results.ratio;
      assert.equal(Math.round((end.scroll + end.top - start.top) * ratio), end.scroll * ratio);
    };
    verifyPosition(paste.start, paste.after);
    verifyPosition(paste.start, undo.point);
    verifyPosition(results.font.before, results.loaded);
    for (const check of [results.image,results.font]) {
      verifyPosition(check.before, check.point);
      assert.ok(check.same && check.saved && check.history);
      assert.deepEqual(check.errors, []);
      assert.equal(check.point.head, check.before.head);
    }
  } finally {
    writeFileSync(path.join(artifacts,"page-resources.json"),JSON.stringify(results,null,2));
  }
};
