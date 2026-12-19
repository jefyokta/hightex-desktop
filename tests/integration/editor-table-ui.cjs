// Isolated application editor. Run with Electron tests/integration/editor-table-ui.cjs.
const assert = require("node:assert/strict");

exports.run = async ({ execute, until, win }) => {
  const wait = code => until(code, 4500);
  const click = async selector => {
    const target = `document.querySelector(${JSON.stringify(selector)})`;
    await wait(target);
    await execute(`${target}.click();await new Promise(requestAnimationFrame)`);
  };
  const grip = (axis, index) => `[data-table-grip="${axis}"][data-index="${index}"]`;
  const openGrip = async (axis, index) => {
    await execute(`focusCell(${axis === "row" ? index : 1},${axis === "column" ? index : 0})`);
    await click(grip(axis, index));
    await wait("document.querySelector('[data-editor-context-menu]')");
  };
  const key = async (key, shiftKey = false) => {
    await execute(`document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{
      bubbles:true,cancelable:true,key:'${key}',shiftKey:${shiftKey}}))`);
  };
  await execute(`
    await waitSaved();window.editor.sourceFile=async()=>undefined;window.application={isDev:false};
    await import('/src/css/workspace.css');
    await db.chapters.put({id:'fixture.1',content:[
      {type:'heading',attrs:{level:1},content:[{type:'text',text:'Introduction'}]},p('Start'),p('End')
    ]});
    mountApplication();
  `);
  await wait("window.applicationEditor?.isEditable && applicationChapter()==='fixture.1'");
  await execute(`
    window.appEditor=applicationEditor;
    window.content=()=>JSON.stringify(appEditor.getJSON().content);
    window.sourceTable=()=>appEditor.view.dom.querySelector('table');
    window.focusCell=(row,col)=>{
      const p=sourceTable().rows[row].cells[col].querySelector('p');
      appEditor.commands.setTextSelection(appEditor.view.posAtDOM(p,0));
      appEditor.view.focus();
    };
    appEditor.commands.focus('end');
  `);
  await click('[data-tour="editor-table"]');
  await wait("document.querySelectorAll('[data-table-picker] .table-size-cell').length===64");
  assert.equal(await execute("return document.querySelectorAll('.table-size-cell[data-highlighted=true]').length"), 9);
  await click(".table-size-cell:nth-child(26)");
  await wait("sourceTable()?.rows.length===4 && !document.querySelector('[data-table-picker]')");
  assert.deepEqual(await execute("return Array.from(sourceTable().rows[0].cells,cell=>cell.tagName)"), ["TH", "TH"]);
  await execute("focusCell(1,0)");
  await wait("document.querySelectorAll('[data-table-grip=row]').length===1 && document.querySelectorAll('[data-table-grip=column]').length===1");
  await key("F10", true);
  await wait("document.querySelector('[data-menu-group=select]')");
  await key("ArrowDown");
  await key("ArrowRight");
  await wait("document.querySelector('[data-section=insert]')");
  await key("Escape");
  await wait("!document.querySelector('[data-editor-context-menu]')");
  await key("Tab");
  assert.equal(await execute("return appEditor.view.domAtPos(appEditor.state.selection.from).node.closest('td').cellIndex"), 1);
  await key("Tab", true);
  assert.equal(await execute("return appEditor.view.domAtPos(appEditor.state.selection.from).node.closest('td').cellIndex"), 0);
  await execute(`
    window.tableBefore=content();window.rectBefore=sourceTable().getBoundingClientRect().toJSON();
  `);
  await wait(`(()=>{
    const cell=sourceTable().rows[1].cells[0].getBoundingClientRect();
    const dot=document.querySelector('[data-table-options]')?.getBoundingClientRect();
    return dot && Math.abs(dot.left+dot.width/2-cell.right)<1 &&
      Math.abs(dot.top+dot.height/2-cell.bottom)<1;
  })()`);
  await execute(`
    const target=sourceTable().rows[3].cells[1], box=target.getBoundingClientRect();
    target.dispatchEvent(new PointerEvent("pointermove",{
      bubbles:true, clientX:box.left+10, clientY:box.top+10
    }));
  `);
  await wait(`document.querySelector('[data-table-grip=row][data-index="3"]') &&
    document.querySelector('[data-table-grip=column][data-index="1"]')`);
  assert.equal(await execute("return appEditor.view.domAtPos(appEditor.state.selection.from).node.closest('td').cellIndex"), 0);
  await execute("sourceTable().rows[1].cells[0].dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}))");
  await click("[data-table-options]");
  await wait("document.querySelector('[data-menu-group=align]') && !document.querySelector('[data-menu-group=move]')");
  await key("Escape");
  await openGrip("row", 1);
  await wait("document.querySelector('[data-table-selection][data-structural=true]')");
  assert(await execute(`return appEditor.state.selection.isRowSelection() &&
    !document.querySelector('[data-guide-popup=selection]') && !document.querySelector('#page [data-table-controls]') &&
    content()===tableBefore && JSON.stringify(sourceTable().getBoundingClientRect().toJSON())===JSON.stringify(rectBefore)`));
  await click("[data-menu-group=align]");
  await click("[data-section=align] button:nth-of-type(3)");
  await wait("sourceTable().rows[1].querySelectorAll('td.center').length===2");
  await openGrip("column", 1);
  await wait("appEditor.state.selection.isColSelection()");
  await click("[data-menu-group=move]");
  await click("[data-section=move] button:nth-last-child(2)");
  await wait("appEditor.state.selection.$anchorCell.index()===0");
  await execute("focusCell(1,0);window.preInsert=content()");
  await execute("document.querySelector('#page').style.zoom='80%'");
  await wait(`(()=>{
    const grip=document.querySelector('[data-table-grip=row][data-index="1"]');
    if (!grip) return false;
    const row=sourceTable().rows[1].getBoundingClientRect(),g=grip.getBoundingClientRect();
    return Math.abs((g.top+g.bottom-row.top-row.bottom)/2)<1;
  })()`);
  await execute("document.querySelector('#page').style.zoom=''");
  await openGrip("row", 1);
  await click("[data-editor-context-menu] button:nth-of-type(2)");
  await wait("sourceTable().rows.length===5");
  await execute("window.postInsert=content();appEditor.commands.undo()");
  assert(await execute("return content()===preInsert"), "One undo must restore the table before insertion");
  await execute("appEditor.commands.redo()");
  assert(await execute("return content()===postInsert"), "Redo must restore the inserted row and its IDs");
  await click("[data-insert=column]");
  await wait("sourceTable().rows[0].cells.length===3");
  await openGrip("row", 2);
  await click("[data-editor-context-menu] button:nth-of-type(5)");
  await wait("sourceTable().rows[2].cells[0].colSpan===3");
  await openGrip("row", 2);
  await click("[data-editor-context-menu] button:nth-of-type(5)");
  await wait("sourceTable().rows[2].cells.length===3");
  await openGrip("row", 2);
  await click("[data-editor-context-menu] button:last-child");
  await wait("sourceTable().rows.length===4");
  await openGrip("column", 1);
  await click("[data-editor-context-menu] button:last-child");
  await wait("sourceTable().rows[0].cells.length===2");
  await execute("appEditor.commands.focus('end')");
  await click("[data-tour=editor-grid]");
  await wait("document.querySelector('[data-table-picker=grid]')");
  await execute(`
    const inputs=document.querySelectorAll('[data-table-picker] input');
    for(const [i,input] of inputs.entries()){
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,i===0?'3':'9');
      input.dispatchEvent(new Event('input',{bubbles:true}));
    }
  `);
  await click("[data-table-picker] button[type=submit]");
  await wait("appEditor.view.dom.querySelector('table[data-type=grid]')?.rows.length===9");
  assert.equal(await execute("return appEditor.view.dom.querySelectorAll('table[data-type=grid] th').length"), 0);
  await execute("await waitSaved()");
  await wait("JSON.stringify((await db.chapters.get('fixture.1')).content)===content()");
  win.setContentSize(760, 610);
  await execute(`
    window.beforeReload=content();
    appEditor.commands.setContent({type:'doc',content:[appEditor.getJSON().content[0],makeTable(80),p('After')]});
    await waitSaved();
  `);
  await wait("applicationLayout().pages>=2 && sourceTable()?.rows.length===80");
  await execute("sourceTable().rows[72].scrollIntoView({block:'center'});focusCell(72,0)");
  await wait("document.querySelector('[data-table-grip=row][data-index=\"72\"]')");
  const edge = await execute(`
    appEditor.view.dispatch(nativeEditor.closeHistory(appEditor.state.tr));
    window.edgeCell=sourceTable().rows[72].cells[0];
    window.idleGuide=getComputedStyle(edgeCell,'::before').backgroundColor;
    window.beforeEdge=content();
    const rect=edgeCell.getBoundingClientRect();
    return {x:Math.round(rect.right-2),y:Math.round((rect.top+rect.bottom)/2)};
  `);
  win.webContents.sendInputEvent({type:"mouseMove", ...edge});
  await wait("edgeCell.classList.contains('column-resize-edge')");
  assert(await execute("return getComputedStyle(edgeCell,'::before').backgroundColor!==idleGuide"));
  await win.webContents.insertText("x");
  await wait("edgeCell.textContent.startsWith('x')");
  assert(await execute(`return edgeCell.isConnected && edgeCell.classList.contains('column-resize-edge')
    && !sourceTable().querySelector('.column-resize-handle')`));
  await execute("appEditor.commands.undo()");
  assert(await execute("return content()===beforeEdge"));
  win.webContents.sendInputEvent({type:"mouseDown", ...edge, button:"left", clickCount:1});
  win.webContents.sendInputEvent({type:"mouseMove", x:edge.x+35, y:edge.y, modifiers:["leftButtonDown"]});
  await wait("document.querySelector('.table-column-resize-feedback')");
  win.webContents.sendInputEvent({type:"keyDown", keyCode:"Escape"});
  win.webContents.sendInputEvent({type:"keyUp", keyCode:"Escape"});
  win.webContents.sendInputEvent({type:"mouseUp", ...edge, button:"left", clickCount:1});
  await wait("!document.querySelector('.table-column-resize-feedback')");
  win.webContents.sendInputEvent({type:"mouseMove", x:edge.x-35, y:edge.y});
  await wait("!sourceTable().querySelector('.column-resize-edge')");
  assert(await execute("return content()===beforeEdge"));
  await click(grip("row", 72));
  assert(await execute("return sourceTable().rows[72].querySelectorAll('.selectedCell').length===2"));
  await key("Escape");
  await execute("appEditor.commands.setContent({type:'doc',content:JSON.parse(beforeReload)});await waitSaved()");
  await wait("content()===beforeReload");
  await execute("mountApplication('/document/fixture/1/')");
  await wait("applicationEditor && applicationEditor!==appEditor && applicationEditor.isEditable");
  assert.equal(await execute("return JSON.stringify(applicationEditor.getJSON().content)===beforeReload"), true);
  assert.deepEqual(await execute("return errors"), []);
  console.log("PASS table picker, grid, keyboard, grip selection, align, move, insert, merge/split, undo/redo, typing at column edge, resize cancellation, paginated row and reopen");
};

if (process.argv[1] && require("node:path").resolve(process.argv[1]) === __filename) {
  process.env.HIGHTEX_TABLE_UI = "1";
  process.env.HIGHTEX_EDITOR_SIDEBAR = "1";
  require("./editor-pagination.cjs");
}
