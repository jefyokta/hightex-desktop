// HIGHTEX_REFERENCE_PICKER=1 uses the isolated editor and a stub Zotero adapter.
const assert = require("node:assert/strict");

exports.run = async ({ execute, until }) => {
  const wait = condition => until(condition, 5000);
  await execute(`
    await waitSaved();
    window.application={isDev:false};
    Object.assign(window.editor,{sourceFile:async()=>undefined,has:async()=>false});
    Object.assign(hightex.cloud,{context:async()=>({sessionId:'test'}),binding:async()=>null,list:async()=>({commits:[]})});
    const records=['a','b','c'].map((key,index)=>({
      key, bib:'@book{'+key+',author={Writer, John},year={202'+index+'},title={Pickerfixture '+key+'}}'
    }));
    await db.cite.bulkPut(records);
    window.zotero={
      searchItems:async(host,port,query)=>query==='duplicate'?[{key:'remote',title:'Duplicate'}]:[],
      exportBibtex:async()=>{window.exported=true;return records[0].bib}
    };
    await config.set({zotero:{enabled:true,host:'localhost',port:23119}});
    window.picker=()=>document.querySelector('[data-reference-picker]');
    window.options=()=>Array.from(picker().querySelectorAll('[role=option]'));
    window.activeOption=()=>options().find(button=>button.ariaSelected==='true')?.innerText;
    window.search=value=>{
      const field=picker().querySelector('input');
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(field,value);
      field.dispatchEvent(new Event('input',{bubbles:true}));
    };
    window.press=key=>picker().querySelector('input').dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}));
    mountApplication();
  `);
  await wait("window.applicationEditor?.isEditable && applicationChapter()==='fixture.1'");
  await execute(`
    const editor=applicationEditor;
    editor.commands.insertContentAt(editor.state.doc.content.size,{
      type:'paragraph',content:[{type:'cite',attrs:{cite:'a|missing'}}],
    });
    window.keys=()=>editor.state.doc.lastChild.firstChild.attrs.cite;
  `);
  await wait("document.querySelector('cite[data-citation-status=error]')");
  await execute("document.querySelector('cite[data-citation-status=error]').click()");
  await wait("document.querySelector('[data-missing-citation] button')");
  await execute("document.querySelector('[data-missing-citation] button').click()");
  await wait("picker()?.querySelector('input')");
  await execute("search('Pickerfixture')");
  await wait("options().length===3 && activeOption()?.includes('Pickerfixture b')");
  assert.ok(await execute("return options()[0].disabled"));
  await execute("options()[0].click();press('ArrowUp')");
  await wait("activeOption()?.includes('Pickerfixture c')");
  await execute("press('ArrowDown')");
  await wait("activeOption()?.includes('Pickerfixture b')");
  await execute("search('Pickerfixture 2020')");
  await wait("options().length===1 && !activeOption()");
  await execute("press('Enter');search('duplicate')");
  await wait("activeOption()?.includes('Duplicate')");
  await execute("press('Enter')");
  await wait("window.exported && !options()[0].disabled");
  assert.equal(await execute("return keys()"), "a|missing");
  await execute("search('Pickerfixture')");
  await wait("activeOption()?.includes('Pickerfixture b')");
  await execute("press('Enter')");
  await wait("keys()==='a|b'");
  console.log("PASS duplicate local and imported sources, arrow navigation and replacement");
};
