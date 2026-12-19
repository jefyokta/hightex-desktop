// Exercise native wheel routing and queued pagination on a long text-only chapter.
const assert = require("node:assert/strict");
const { mount } = require("./editor-paginated-app.cjs");

exports.run = async ({ execute, until, win }) => {
  await execute(`
    await waitSaved();
    const chapter=await db.chapters.get('fixture.1');
    chapter.content=[chapter.content[0],...Array.from({length:420},(_,i)=>p('Paragraf '+i+'. '+sentence.repeat(2)))];
    await db.chapters.put(chapter);
  `);
  await mount({execute, until});
  await until("probe.state().numbering?.labels && !probe.state().numbering.pending");
  assert(await execute("return probe.state().layout.pages > 10"));
  const driver = win.webContents.debugger;
  driver.attach("1.3");
  try {
    const wheel = (modifiers, deltaY) => driver.sendCommand("Input.dispatchMouseEvent", {
      type: "mouseWheel", x: 525, y: 480, deltaX: 0, deltaY, modifiers,
    });
    await execute(`
      const port=probe.port;
      window.scrollTest={cancelable:0,samples:[],wheel:0};
      port.addEventListener('scroll',()=>{
        scrollTest.samples.push([performance.now(),port.scrollTop]);
      },{passive:true});
      port.addEventListener('wheel',event=>{
        if (event.ctrlKey || event.metaKey) return;
        scrollTest.wheel++;
        if(event.cancelable) scrollTest.cancelable++;
      },{passive:true});
      probe.e.commands.focus('start');await probe.frames();
      port.scrollTop=0;
      await probe.frames();
      window.dispatchEvent(new KeyboardEvent('keydown',{key:'Control',ctrlKey:true}));
    `);
    await wheel(2, -100);
    await until("probe.point().scale > 1");
    await execute(`
      window.dispatchEvent(new KeyboardEvent('keydown',{key:'0',ctrlKey:true}));
      window.dispatchEvent(new KeyboardEvent('keyup',{key:'Control'}));
      await probe.frames();
      const {e}=probe;
      e.commands.setTextSelection(3);
      e.commands.insertContent('z');
      scrollTest.source=e.state.doc;
      scrollTest.selection=e.state.selection;
      scrollTest.samples=[];
    `);
    const events = [];
    for (let i = 0; i < 64; i++) {
      events.push(wheel(0, 86));
      await new Promise(resolve=>setTimeout(resolve,16));
    }
    await Promise.all(events);
    const result = await execute(`
      const {samples,wheel,cancelable}=scrollTest;
      const gaps=samples.slice(1).map(([t],i)=>t-samples[i][0]);
      return {wheel,cancelable,events:samples.length,maxGap:Math.round(Math.max(...gaps)),
        offset:probe.port.scrollTop,scale:probe.point().scale,pending:probe.state().pending};
    `);
    console.log("Long chapter wheel",result);
    assert(result.wheel > 0 && result.events > 0 && result.offset > 3000);
    assert.equal(result.cancelable, 0, "Ordinary wheel input is waiting on the renderer");
    assert.equal(result.scale, 1);
    assert(result.pending, "Reflow started during the scroll gesture");
    await until("probe.state().result && !probe.state().pending && !probe.state().numbering?.pending");
    assert(await execute(`
      await waitSaved();
      const {e}=probe;
      return probe.port.scrollTop>3000 && e.state.doc===scrollTest.source &&
        e.state.selection.eq(scrollTest.selection) &&
        probe.state().numbering.labels.length===probe.state().layout.pages && await probe.saved();
    `));
    assert.deepEqual(await execute("return errors"), []);
    console.log("PASS wheel, zoom, delayed reflow, numbering, selection and saved content");
  } finally {
    driver.detach();
  }
};
