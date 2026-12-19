const assert = require("node:assert/strict");
const { writeFileSync } = require("node:fs");
const path = require("node:path");
const {
  installInputMetrics,
  disposeInputMetrics,
  inputBatch,
  settled,
} = require("./editor-input-metrics.cjs");

const end = (event) => event.start + event.ms;
const tables = process.env.HIGHTEX_PAGINATION_PROFILE === "tables";

function breakdown({ profile, publications }) {
  const events = (name) => profile.phases.filter(({ phase }) => phase === name);
  const duration = (name) => events(name).reduce((sum, event) => sum + event.ms, 0);
  const single = (name) => {
    const entries = events(name);
    assert.equal(entries.length, 1, `Expected one ${name} per isolated edit`);
    return entries[0];
  };
  const [{ edit, ready }] = publications;
  const layout = single("layout");
  const compile = single("compile");
  const paginate = single("paginate");
  const passes = events("convergence");
  const generated = events("generated");
  const destroy = events("snapshot.destroy");
  assert.ok(passes.length > 0);
  assert.equal(generated.length, passes.length * 2);
  assert.equal(destroy.length, passes.length);
  assert.equal(events("apply").length, passes.length);

  // Each pass fits its snapshot before collecting the leading generated blocks.
  let setupAndFit = 0;
  let flow = 0;
  for (const [index, pass] of passes.entries()) {
    const start = index ? end(passes[index - 1]) : paginate.start;
    const collect = generated[2 * index].start;
    const release = destroy[index].start;
    assert.ok(start <= collect && collect <= release && release <= pass.start);
    setupAndFit += collect - start;
    flow += release - collect;
  }
  const teardown = duration("snapshot.destroy");
  const timings = {
    wait: layout.start - edit,
    sourceAndOptions: compile.start - layout.start,
    prepareCompiler: paginate.start - compile.start,
    setupAndFit,
    flow,
    teardown,
    applyAndConverge: paginate.ms - setupAndFit - flow - teardown,
    finalizeCompiler: end(compile) - end(paginate),
    publish: ready - end(compile),
  };
  // Nested observations, including DOM copying during snapshot setup.
  const detail = {
    source: single("source").ms,
    presentation: duration("presentation"),
    copy: duration("snapshot.copy"),
    planner: duration("plan"),
    margin: duration("snapshot.margin"),
    spacer: duration("snapshot.spacer"),
    apply: duration("apply"),
    convergence: duration("convergence"),
  };
  return { passes: passes.length, work: ready - layout.start, timings, detail };
}

async function sample(context, profile) {
  const { execute, until } = context;
  await installInputMetrics(execute, "fixture.1", profile);
  try {
    await execute(`
      setPages(false);
      editor.commands.setContent(benchmarkSource);
      await waitSaved();
      await document.fonts.ready;
      // Replaying the same edits must not short-circuit through published plans.
      const {documentLayoutCache}=await import('/src/editor/document/layout-cache.ts');
      benchmark.cache=documentLayoutCache();
      benchmark.cache.clear();
      benchmark.initialHits=benchmark.cache.stats.hits;
      setPages(true);
    `);
    await settled(context);
    const edits = [];
    // Warm up separately, then edit one paragraph at a time on the same surface.
    const middle = tables ? "cell" : 40;
    for (const index of [40, 0, middle, 79, 0, middle, 79]) {
      await execute(`
        const paragraphs = [], cells = [];
        editor.state.doc.descendants((node, pos, parent) => {
          if (node.type.name !== 'paragraph') return;
          if (parent.type.name === 'doc') paragraphs.push(pos + 5);
          if (parent.type.name === 'tableCell') cells.push(pos + 2);
        });
        const target = ${JSON.stringify(index)};
        const position = target === 'cell' ? cells[Math.floor(cells.length / 2)] : paragraphs[target];
        if (!position) throw Error('Missing profile edit target ' + target);
        benchmark.position = position;
        editor.commands.setTextSelection(position);
        editor.commands.focus();
      `);
      await until("document.activeElement===editor.view.dom");
      await settled(context);
      const batch = await inputBatch(context, "paced", 1);
      assert.equal(batch.reflows.length, 1);
      const actual = await execute(`
        const pos = benchmark.position;
        if (editor.state.doc.textBetween(pos, pos + 1) !== 'x') throw Error('Unexpected edit position');
        return {source:editor.getJSON(), plan:layout(), selection:editor.state.selection.toJSON()};
      `);
      edits.push({
        index, actual, pages: batch.state.pages, editToReady: batch.reflows[0],
        ...(profile && { ...breakdown(batch), ...batch.profile, publications: batch.publications }),
      });
    }
    assert.equal(await execute("return benchmark.cache.stats.hits - benchmark.initialHits"), 0);
    return edits.slice(1);
  } finally {
    await disposeInputMetrics(execute);
  }
}

exports.run = async (context) => {
  const { win, execute, artifacts } = context;
  const report = { electron: process.versions.electron, cases: [] };
  const output = path.join(artifacts, "pagination-profile.json");
  if (process.env.HIGHTEX_INPUT_CDP) win.showInactive();
  else {
    win.show();
    win.focus();
    win.webContents.focus();
  }
  win.webContents.debugger.attach("1.3");
  try {
    const sizes = tables ? [30, 90] : [0, 30];
    for (const rows of sizes) {
      await execute(`
        setPages(false);
        const content=Array.from({length:80},(_,i)=>p('Paragraf '+i+'. '+'Pengukuran isi bab. '.repeat(8)));
        if(${rows})content.splice(40,0,makeTable(${rows}));
        editor.commands.setContent({type:'doc',content});
        await waitSaved();
        window.benchmarkSource=editor.getJSON();
      `);
      // Reverse order on the second chapter to expose warm-up effects.
      const profileFirst = rows === sizes[1];
      const first = await sample(context, profileFirst);
      const second = await sample(context, !profileFirst);
      const [control, profiled] = profileFirst ? [second, first] : [first, second];
      const edits = profiled.map(({ actual, ...edit }, index) => {
        assert.deepEqual(actual, control[index].actual, `Source or plan changed on edit ${index}`);
        if (tables) edit.table = require("./table-profile.cjs").breakdown(edit);
        return { ...edit, control: control[index].editToReady };
      });
      report.cases.push({ rows, edits });
      writeFileSync(output, JSON.stringify(report, null, 2));
      console.log("Table rows", rows);
      console.table(edits.map(({ index, pages, editToReady, control, work, passes, timings, table }) => {
        const values = { pages, editToReady, control, work, passes, ...(table ?? timings) };
        for (const key of Object.keys(values)) values[key] = Number(values[key].toFixed(2));
        return { index, ...values };
      }));
    }
    assert.deepEqual(await execute("return window.errors"), []);
    console.log("PASS pagination profile", output);
  } finally {
    win.webContents.debugger.detach();
  }
};
