// HIGHTEX_PAGE_INPUT=1 HIGHTEX_INPUT_CDP=1 with editor-pagination.cjs.
const assert = require("node:assert/strict");
const { writeFileSync } = require("node:fs");
const path = require("node:path");

const { mount, ready } = require("./editor-paginated-app.cjs");

const codes = {
  ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40,
  Enter: 13, Backspace: 8, Delete: 46,
};

exports.run = async ({ execute, until, win, artifacts }) => {
  const cdp = win.webContents.debugger;
  const results = [];

  const insert = text => cdp.sendCommand("Input.insertText", { text });
  async function press(key, shift = false) {
    const event = { key, code: key, windowsVirtualKeyCode: codes[key], modifiers: shift ? 8 : 0 };
    await cdp.sendCommand("Input.dispatchKeyEvent", { ...event, type: "keyDown" });
    await cdp.sendCommand("Input.dispatchKeyEvent", { ...event, type: "keyUp" });
  }

  win.showInactive();
  cdp.attach("1.3");
  try {
    await mount({ execute, until });
    await execute(`
      const {e} = probe;
      probe.trace = [];
      const {paginationKey} = await import('/src/editor/pagination/state.ts');
      probe.frame = () => {
        const {head} = e.state.selection;
        const gaps = probe.state().decorations.find(head-4,head+4,s=>s.paginationBreak)
          .map(d=>[d.from,d.to]);
        return {...probe.point(),gaps};
      };
      e.on('beforeTransaction', ({transaction}) => {
        if (transaction.docChanged || transaction.getMeta(paginationKey)?.compiled)
          probe.trace.push({phase:transaction.docChanged?'edit':'publish',...probe.frame()});
      });
      probe.cut = applicationLayout().breaks.find(b => b.kind==='line').from;
      probe.start = async (offset = 0) => {
        e.view.focus();
        e.commands.setTextSelection(probe.cut + offset);
        probe.isolate();
        await probe.frames();
        probe.port.scrollTop += probe.point().top - (offset < 0 ? 260 : 570);
        await probe.frames();
        probe.trace = [];
        return probe.point();
      };
    `);
    const { cut, ratio } = await execute("return {cut:probe.cut,ratio:devicePixelRatio}");
    const staysInPlace = (start, trace, end) => {
      const provisional = trace.filter(sample => sample.phase === "publish");
      return provisional.length > 0 && end.top === start.top &&
        provisional.every(sample => Math.abs(sample.top - start.top) * ratio <= 0.5);
    };
    for (const [key, offset] of [
      ["ArrowLeft", 0], ["ArrowRight", -1], ["ArrowUp", 6], ["ArrowDown", -6],
    ]) {
      for (const shift of [false, true]) {
        const start = await execute(`return probe.start(${offset})`);
        await press(key, shift);
        const result = await execute(`
          await probe.frames();
          const {e,cut} = probe;
          return {after:probe.point(), same:e.state.doc.eq(probe.original),
            target:e.view.coordsAtPos(cut + ${offset < 0 ? 1 : -1}).top};
        `);
        const { head, anchor, top } = result.after;
        const crossed = key === "ArrowLeft" ? head === cut - 1 :
          key === "ArrowRight" ? head === cut :
          top === result.target && (offset < 0 ? head >= cut : head < cut);
        const ok = crossed && anchor === (shift ? start.head : head) && result.same;
        results.push({key, shift, start, ...result, ok});
        console.log(key, shift, start.head, head, top, result.target, ok);
      }
    }

    for (const key of ["Backspace", "Delete", "Enter", "Shift+Enter", "accent", "emoji", "burst"]) {
      const start = await execute("return probe.start()");
      if (key === "accent") {
        await insert("e\u0301");
        await press("Backspace");
      } else if (key === "emoji") {
        await insert("👩🏽‍💻");
        await execute("probe.e.commands.setTextSelection(probe.cut)");
        await press("Delete");
      } else if (key === "burst") {
        for (const char of "HighTex") await insert(char);
      } else if (key === "Shift+Enter") await press("Enter", true);
      else await press(key);
      await until(ready);
      const result = await execute(`
        await probe.frames();
        await waitSaved();
        const {e,cut,original} = probe;
        const key = ${JSON.stringify(key)};
        const {tr} = nativeEditor.EditorState.create({doc:original});
        if (key === "Backspace") tr.delete(cut-1,cut);
        if (key === "Delete") tr.delete(cut,cut+1);
        if (key === "burst") tr.insertText("HighTex", cut);
        // A split and a hard break allocate a new ID. Match only that ID
        // to the editor, and check uniqueness independently below.
        if (key === "Shift+Enter") {
          const id = e.state.doc.nodeAt(cut)?.attrs.id;
          tr.insert(cut,e.schema.nodes.hardBreak.create({id}));
        }
        if (key === "Enter") {
          const id = e.state.doc.nodeAt(cut+1)?.attrs.id;
          tr.split(cut,1,[{type:e.schema.nodes.paragraph,attrs:{id}}]);
        }
        probe.edited = e.state.doc;
        const ids = [];
        e.state.doc.descendants(node => { if (node.attrs.shouldUnique) ids.push(node.attrs.id) });
        return {after:probe.frame(),trace:probe.trace,same:tr.doc.eq(e.state.doc),
          unique:ids.every(Boolean) && ids.length===new Set(ids).size,
          history:historyDepth(e),
          persisted:await probe.saved(), errors};
      `);
      const expected = cut + ({Backspace:-1,Enter:2,"Shift+Enter":1,burst:7}[key] ?? 0);
      const ok = result.same && result.unique && result.persisted && !result.errors.length &&
        result.after.head === expected && staysInPlace(start, result.trace, result.after);
      results.push({key, start, ...result, ok});
      console.log(key, result.after.head, expected, result.same, result.persisted, ok);
      if (["Backspace","Delete","Enter","Shift+Enter","burst"].includes(key)) {
        for (const action of ["undo", "redo"]) {
          const done = await execute(`probe.trace=[]; probe.isolate(); return probe.e.commands.${action}()`);
          await until(ready);
          const check = await execute(`
            await probe.frames();
            await waitSaved();
            const {e, original, edited} = probe;
            return {point:probe.frame(),trace:probe.trace,same:e.state.doc.eq(${action === "undo" ? "original" : "edited"}),
              history:historyDepth(e),persisted:await probe.saved(),errors};
          `);
          const { point } = check;
          const visible = point.top >= point.ceiling && point.bottom <= point.limit;
          const passed = done && check.same && check.persisted && !check.errors.length &&
            staysInPlace(start, check.trace, point) && point.head === (action === "undo" ? start.head : expected) && visible &&
            check.history.undo === result.history.undo - Number(action === "undo");
          results.push({key:key + " " + action, ...check, visible, ok:passed});
          console.log(key,action,check.same,point.head,point.top,visible,passed);
        }
      }
      await execute("if(!probe.e.state.doc.eq(probe.original)) probe.e.commands.setContent(probe.original.toJSON())");
      await until(ready);
    }
    assert.deepEqual(results.filter(item => !item.ok).map(item => item.key), []);
  } finally {
    cdp.detach();
    writeFileSync(path.join(artifacts, "page-input.json"), JSON.stringify(results, null, 2));
  }
};
