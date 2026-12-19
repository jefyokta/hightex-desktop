// HIGHTEX_EDITOR_SIDEBAR=1 HIGHTEX_EDITOR_KEYWORDS=1 HIGHTEX_EDITOR_PDF_PIPELINE=1
// Run with the isolated editor-pagination.cjs Electron harness.
const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { execFileSync } = require("node:child_process");
const { writeFileSync } = require("node:fs");
const path = require("node:path");
const { strFromU8, strToU8, zipSync } = require("fflate");
const { categoryFixtureFiles } = require("../helpers/category-archive.cjs");

function archive(manual) {
  const files = categoryFixtureFiles(1, manual ? "1.1.0" : "1.0.0");
  const format = JSON.parse(strFromU8(files["format.json"]));
  if (manual) format.keywords = { autoOrder: false };
  format.print.front = format.print.front.filter(section => section.content === "foreword");
  files["format.json"] = strToU8(JSON.stringify(format));
  files["settings.json"] = strToU8(JSON.stringify({ fields: {
    terms: { type: "text-list", from: ["document.keywords.english"] },
    local: { type: "text-list", from: ["document.keywords.indonesian"] },
  }}));
  files["content.html"] = strToU8(`<section>
    <div data-hxc-slot="content"></div>
    <p data-abstract-keywords>Keywords: <span data-hxc-slot="terms" data-hxc-format="comma-spans"></span></p>
    <p>Kata kunci: <span data-hxc-slot="local" data-hxc-format="comma-italics"></span></p>
  </section>`);
  const bytes = Buffer.from(zipSync(files));
  return { digest: createHash("sha256").update(bytes).digest("hex"), data: bytes.toString("base64") };
}

exports.run = async ({ execute, until, win, artifacts, editorPDFTest }) => {
  console.log("Keyword artifacts:", artifacts);
  const automatic = archive(false);
  const manual = archive(true);
  const row = '[data-editor-field="document.keywords.english"]';
  const input = '[data-keyword-editor] input';
  await execute(`
    await waitSaved();
    window.editor.sourceFile=async()=>undefined;
    window.application={isDev:false};
    const identity={categoryId:1,resourceVersion:'1.0.0',digest:'${automatic.digest}'};
    window.decodeFixture = base64 => Uint8Array.from(atob(base64), c=>c.charCodeAt(0));
    const bytes=decodeFixture('${automatic.data}');
    hightex.categoryPackage=async()=>({identity,bytes});
    hightex.latestCategoryFormat=async()=>({status:'ready',identity});
    await db.documents.update('fixture',{categoryFormat:identity, keywords:{indonesian:['_Zebra_', 'apel'],english:['Zinc','apple']}});
    await db.chapters.put({id:'fixture.foreword',content:[p('Keyword example')]});
    window.mountApplication('/document/fixture/foreword');
  `);
  await until(`window.applicationEditor?.isEditable && document.querySelector('${row}')`);
  assert.deepEqual(await execute(`
    const row=document.querySelector('${row}');
    window.keywordSource=JSON.stringify(applicationEditor.getJSON());
    row.querySelector('span').click();
    return [row.textContent.trim(),row.querySelectorAll('[role=button]').length];
  `), ["Keywords: apple, Zinc", 0]);
  await until(`document.querySelector('${input}')`);
  assert.deepEqual(await execute(`
    const input=document.querySelector('${input}');
    window.enterKeyword=(text,key)=>{
      const field=document.querySelector('${input}');
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(field,text);
      field.dispatchEvent(new Event('input',{bubbles:true}));
      if(key) field.dispatchEvent(new KeyboardEvent('keydown',{bubbles:true,key,cancelable:true}));
    };
    return [document.querySelectorAll('[data-editor-ui][role=dialog]').length,
      input.closest('[data-keyword-input]').dataset.keywordInput];
  `), [1, "english"]);
  await execute("enterKeyword('APPLE', ',')");
  await until(`document.querySelector('${input}').getAttribute('aria-invalid')==='true'`);
  await execute("enterKeyword('Cedar', 'Enter')");
  await until(`document.querySelector('[data-keyword-editor]').textContent.includes('Cedar')`);
  await execute("enterKeyword('Beta')");
  const screenshot = async name => {
    const box = await execute(`
      const panel=document.querySelector('[data-keyword-editor]');
      await Promise.allSettled(panel.getAnimations({subtree:true}).map(animation=>animation.finished));
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      const r=panel.getBoundingClientRect();
      return {x:Math.floor(r.left),y:Math.floor(r.top),width:Math.ceil(r.width),height:Math.ceil(r.height)}`);
    const image = await win.webContents.capturePage(box);
    writeFileSync(path.join(artifacts, name + ".png"), image.toPNG());
  };
  await screenshot("keywords");
  assert.equal(await execute(`
    const field=document.querySelector('${input}');
    field.dispatchEvent(new KeyboardEvent('keydown',{key:'f',ctrlKey:true,bubbles:true,cancelable:true}));
    return document.activeElement===field && !document.querySelector('[data-find-replace]');
  `),true);
  await execute(`document.querySelector('[data-keyword-editor] button[type=submit]').click()`);
  await until(`document.querySelector('${row}')?.textContent.includes('apple, Beta, Cedar, Zinc')`);
  await execute(`
    await config.set({language:'id'});
    document.documentElement.classList.add('dark');
    const row=document.querySelector('${row}');
    row.focus();
    row.dispatchEvent(new KeyboardEvent('keydown',{key:' ',bubbles:true,cancelable:true}));
  `);
  await until(`document.querySelector('${input}') && document.querySelector('[data-keyword-editor]').textContent.includes("Simpan")`);
  await screenshot("keywords-id-dark");
  await execute(`enterKeyword('Discard', ',')`);
  await until(`document.querySelector('${input}').disabled`);
  await win.webContents.sendInputEvent({type:"keyDown",keyCode:"Escape"});
  await win.webContents.sendInputEvent({type:"keyUp",keyCode:"Escape"});
  await until(`!document.querySelector('[data-keyword-editor]')`);
  assert.equal(await execute(`return keywordSource===JSON.stringify(applicationEditor.getJSON())`), true);
  await until(`document.activeElement===document.querySelector('${row}')`);
  await execute(`document.querySelector('[data-tour="editor-sidebar"]').click()`);
  await until(`document.querySelector('[data-tour="editor-tab-setting"]')`);
  await execute(`document.querySelector('[data-tour="editor-tab-setting"]').click()`);
  await until(`document.querySelector('[data-keyword-links] a')`);
  assert.deepEqual(await execute(`
    return Array.from(document.querySelectorAll('[data-keyword-links] a'),link=>link.getAttribute('href'));
  `), ['/document/fixture/foreword','/document/fixture/foreword']);
  await execute(`document.querySelector('[data-tour="editor-sidebar"]').click()`);
  editorPDFTest.connect(win.webContents.getURL());
  for (const [preview, expected] of [[false, "apple, Beta, Cedar, Zinc"], [true, "Zinc, apple, Cedar, Beta"]]) {
    await execute(`
      const {captureDocumentPDF}=await import('/src/document-export/capture.ts');
      const {CategoryFormat}=await import('/src/document-engine/category/index.ts');
      const bytes=decodeFixture('${manual.data}');
      const format=${preview} ? await CategoryFormat.read(bytes,await CategoryFormat.identify(bytes)) : undefined;
      const snapshot=await captureDocumentPDF('fixture',AbortSignal.timeout(30000),undefined,{},format);
      await window.editorPDFExperimental.export(snapshot,crypto.randomUUID());
    `);
    const text = execFileSync("pdftotext", ["-layout",editorPDFTest.outputs.at(-1),"-"],{encoding:"utf8"}).replace(/\s+/g," ");
    assert.ok(text.includes(expected), expected);
    assert.ok(text.includes(preview ? "Zebra, apel" : "apel, Zebra"));
  }
  assert.deepEqual(await execute("return (await db.documents.get('fixture')).keywords"), {
    indonesian: ["_Zebra_", "apel"], english: ["Zinc", "apple", "Cedar", "Beta"],
  });
  await execute(`
    window.originalMetadata=await db.documents.get("fixture");
    window.showMetadata=async data=>mountMetadata({
      document:data, categories:await hightex.categories(),
      onClose:()=>{}, onSave:async metadata=>{window.submitted=metadata.keywords},
    });
    await showMetadata(originalMetadata);
  `);
  const local = '[data-document-dialog] [data-keyword-input="indonesian"]';
  await until(`document.querySelector('${local} input')`);
  await execute(`document.querySelector('${local} button').click()`);
  await until(`!document.querySelector('${local}').textContent.includes("Zebra")`);
  await execute(`
    const input=document.querySelector('${local} input');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(input,"  Naskah  ");
    input.dispatchEvent(new Event("input",{bubbles:true}));
    const remote={...originalMetadata, keywords:{...originalMetadata.keywords,english:["Remote"]}};
    await showMetadata(remote);
  `);
  await until(`document.querySelector('[data-keyword-input="english"]').textContent.includes('Remote')`);
  await execute(`document.querySelector('[data-document-dialog] button[type=submit]').click()`);
  await until("window.submitted");
  assert.deepEqual(await execute("return submitted"), { indonesian:["apel","Naskah"], english:["Remote"] });
  console.log("PASS keyword input, storage, both languages, both PDF orders and metadata rebase");
};
