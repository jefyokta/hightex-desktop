// HIGHTEX_TABLE_REVEAL=1 runs only this navigation check through editor-pagination.cjs.
const assert = require("node:assert/strict");

exports.run = async ({ execute, until }) => {
  const ready = chapter => until(
    `window.applicationEditor?.isEditable && applicationChapter()==='fixture.${chapter}' && !document.querySelector('#page')?.hidden`,
  );
  await execute(`
    await waitSaved();
    window.application={isDev:false};
    Object.assign(window.editor,{sourceFile:async()=>undefined,has:async()=>false});
    Object.assign(hightex.cloud,{context:async()=>({sessionId:'test'}),binding:async()=>null,list:async()=>({commits:[]})});
    await db.chapters.put({id:'fixture.2',content:[p('Table'),makeTable(10),p('End')]});
    mountApplication('/document/fixture/1',true);
  `);
  await ready("1");
  await execute("navigate('/document/fixture/2')");
  await ready("2");
  await execute(`
    window.tableReady=()=> {
      const table=applicationEditor.view.dom.querySelector('table');
      if (!table) return false;
      const width=parseFloat(getComputedStyle(table.parentElement).width);
      const columns=table.querySelectorAll(':scope > colgroup > col');
      return width > 1 && columns.length === 2 &&
        [...columns].every(column=>parseFloat(column.style.width)===width/2);
    };
    window.savedTable=JSON.stringify(applicationEditor.getJSON());
    window.storedTable=JSON.stringify(await db.chapters.get('fixture.2'));
  `);
  await until("tableReady()");
  await execute("applicationEditor.view.dom.style.setProperty('width','432px','important')");
  await until("tableReady() && applicationEditor.view.dom.querySelector('col').style.width==='216px'");
  await execute("applicationEditor.view.dom.style.removeProperty('width')");
  await until("tableReady() && applicationEditor.view.dom.querySelector('col').style.width!=='216px'");
  assert.ok(await execute("return savedTable===JSON.stringify(applicationEditor.getJSON())"));
  await execute("navigate('/document/fixture/1')");
  await ready("1");
  assert.ok(await execute("return storedTable===JSON.stringify(await db.chapters.get('fixture.2'))"));
  assert.deepEqual(await execute("return errors.filter(message=>message.includes('ResizeObserver'))"), []);
  console.log("PASS StrictMode table reveal, resize, chapter navigation and source preservation");
};
