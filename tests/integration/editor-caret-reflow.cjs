// HIGHTEX_INPUT_CDP=1 HIGHTEX_CARET_REFLOW=1 with editor-pagination.cjs.
const assert = require("node:assert/strict");
const { writeFileSync } = require("node:fs");
const path = require("node:path");

const { mount, ready } = require("./editor-paginated-app.cjs");

exports.run = async ({ execute, until, win, artifacts }) => {
  win.showInactive();
  win.webContents.debugger.attach("1.3");
  const results = [];
  const text = " tulisan".repeat(15);
  try {
    await mount({ execute, until });
    await execute(`
      const {paginationKey} = await import('/src/editor/pagination/state.ts');
      const {e} = probe;
      const lines = n => ({type:'paragraph',content:Array.from({length:n},(_,i)=>[
        {type:'text',text:'Line '+i},...(i===n-1?[]:[{type:'hardBreak'}])
      ]).flat()});
      e.commands.setContent({type:'doc',content:[
        e.getJSON().content[0],{type:'horizontalRule'},lines(17),lines(17),
        {type:'paragraph',content:[{type:'text',text:'Target'},{type:'hardBreak'},{type:'text',text:'Second'}]},
        p(sentence.repeat(90)),
      ]});
      await waitSaved();
      probe.source = e.getJSON();
      e.state.doc.forEach((node,pos) => {
        if (!node.textContent.startsWith('Target')) return;
        probe.target = pos;
        probe.end = pos + node.nodeSize - 1;
      });
      e.on('beforeTransaction', ({transaction}) => {
        if (!probe.recording || !transaction.getMeta(paginationKey)?.compiled) return;
        probe.recording = false;
        probe.before = probe.point();
        probe.doc = e.state.doc;
        probe.selection = e.state.selection;
        probe.history = historyDepth(e);
      });
    `);
    await until(ready);

    async function edit(name, { y = 740, remove = false, input = text, interrupt = "" } = {}) {
      const start = await execute(`
        const {e, port, end} = probe;
        e.view.focus();
        e.commands.setTextSelection(end + ${remove ? text.length : 0});
        await probe.frames();
        port.scrollTop += probe.point().top - ${y};
        await probe.frames();
        probe.before = null;
        probe.recording = true;
        return probe.point();
      `);
      if (remove) {
        await execute(`probe.e.commands.deleteRange({from:probe.end,to:probe.end+${text.length}})`);
      } else {
        await win.webContents.debugger.sendCommand("Input.insertText", { text: input });
      }
      if (interrupt) await execute(interrupt);
      await until("probe.before && " + ready);
      const result = await execute(`
        await probe.frames();
        await waitSaved();
        const {e, before, doc, selection, history, target} = probe;
        const saved = await db.chapters.get('fixture.1');
        const after = probe.point();
        return {before, after, residual:after.top-before.top, ratio:devicePixelRatio,
          breaks:applicationLayout().breaks.map(b=>[b.from,b.kind,b.height]),target,
          sameDoc:doc===e.state.doc,sameSelection:selection.eq(e.state.selection),
          history,afterHistory:historyDepth(e),
          persisted:JSON.stringify(saved.content)===JSON.stringify(e.getJSON().content),errors};
      `);
      results.push({ name, start, ...result });
      const { before, after, residual, breaks, target } = result;
      console.log(name, { y: [start.top, before.top, after.top], residual,
        scroll: [start.scroll, before.scroll, after.scroll], scale:after.scale });
      assert.deepEqual(result.errors, []);
      assert.ok(result.sameDoc, name + " changed the document during publication");
      assert.ok(result.sameSelection, name + " changed the selection during publication");
      assert.ok(result.persisted, name + " did not persist the edited content");
      assert.deepEqual(result.history, result.afterHistory);
      assert.equal(after.focus, before.focus);
      assert.equal(after.left, before.left);
      const moved = !remove && input === text;
      assert.equal(breaks.some(([from,kind]) => from === target && kind === "block"), moved);
      if (interrupt || (!moved && !remove)) {
        assert.equal(after.scroll, before.scroll);
      } else {
        assert.equal(before.head, start.head + (remove ? -text.length : input.length));
        assert.ok(after.focus && after.bottom <= after.limit && after.top > 0);
        assert.ok(remove ? after.scroll < before.scroll : after.scroll > before.scroll);
        // The native scroll offset is rounded to the nearest device pixel.
        assert.equal(Math.round((after.scroll + residual) * result.ratio), after.scroll * result.ratio);
      }
      return { start, ...result };
    }

    async function reset() {
      await execute("probe.e.commands.setContent(probe.source); await waitSaved()");
      await until(ready);
    }

    const insert = await edit("insert");
    assert.ok(insert.before.top > insert.start.top);
    assert.ok(insert.before.bottom < insert.before.limit);
    await edit("delete", { y: 340, remove: true });
    await edit("same page", { input: "x" });
    await reset();
    await execute(`
      document.getElementById('container').dispatchEvent(new WheelEvent('wheel',
        {bubbles:true,ctrlKey:true,deltaY:-250,cancelable:true}));
      await probe.frames();
    `);
    const zoom = await edit("zoom");
    assert.equal(zoom.after.scale, 1.25);
    await execute("window.dispatchEvent(new KeyboardEvent('keydown',{ctrlKey:true,key:'0'})); await probe.frames()");
    await reset();
    const scrolled = await edit("scroll", { y: 420, interrupt: "probe.port.scrollTop += 90" });
    assert.equal(scrolled.before.scroll, scrolled.start.scroll + 90);
    await reset();
    await edit("wheel", {
      y: 420,
      interrupt: "probe.port.dispatchEvent(new WheelEvent('wheel', {bubbles:true, deltaY:20}))",
    });
    await reset();
    const selected = await edit("selection", {
      y: 420,
      interrupt: "probe.e.commands.setTextSelection({from:probe.end,to:probe.end+3})",
    });
    assert.equal(selected.before.head - selected.before.anchor, 3);
    await reset();
    const moved = await edit("move caret", {
      y: 420,
      interrupt: "probe.e.commands.setTextSelection(probe.end)",
    });
    assert.equal(moved.before.head, moved.start.head);
    await reset();
    const blurred = await edit("blur", { y: 420, interrupt: "probe.e.view.dom.blur()" });
    assert.equal(blurred.before.focus, false);
    await reset();
    const edge = await edit("bottom edge", { y: insert.before.limit - 24 });
    assert.ok(edge.before.scroll > edge.start.scroll);
  } finally {
    win.webContents.debugger.detach();
    writeFileSync(path.join(artifacts, "caret.json"), JSON.stringify(results, null, 2));
  }
};
