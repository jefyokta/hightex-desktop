const assert = require("node:assert/strict");

exports.run = async ({
  execute,
  until,
  click,
  open,
  close,
  screenshot,
  win,
  errors,
  artifacts,
}) => {
  const input = async (name, value) => {
    await execute(
      `(()=>{const el=document.querySelector('[data-reference-edit] [name="${name}"]');const setter=Object.getOwnPropertyDescriptor(el.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype,'value').set;setter.call(el,${JSON.stringify(value)});el.dispatchEvent(new Event('input',{bubbles:true}))})()`,
    );
    await until(
      `document.querySelector('[data-reference-edit] [name="${name}"]').value===${JSON.stringify(value)}`,
    );
  };
  const edit = async () => {
    await click("[data-reference-edit-trigger]");
    await until('document.querySelector("[data-reference-edit]")');
  };
  const cancel = () =>
    click('[data-reference-edit] footer button[type="button"]');
  const save = () => click('[data-reference-edit] button[type="submit"]');
  await until('document.querySelector("[data-citation-key=stored-key]")');
  const original = await execute('db.cite.get("stored-key")');
  await open("stored-key");
  await edit();
  assert.equal(
    await execute(
      'document.querySelectorAll("[data-reference-edit] [name=abstract]").length',
    ),
    0,
  );
  await execute(
    'document.querySelector(\'[data-reference-edit] [name="title"]\').click()',
  );
  await execute("new Promise(resolve=>setTimeout(resolve,120))");
  assert(
    await execute('!!document.querySelector("[data-reference-edit]")'),
    "Clicking inside the edit form must not close the viewer dialog",
  );
  await screenshot("edit-light.png");
  await execute(`(async()=>{
    const { bib } = await db.cite.get("stored-key");
    await db.cite.put({ key: "already-stored", bib: bib
      .replace("Designing better research", "Other title")
      .replace("abstract={Keep this abstract},", "") });
  })()`);
  await input("title", "Other title");
  await save();
  await until('document.querySelector("[data-reference-edit] [role=alert]")?.textContent.includes("already-stored")');
  assert.equal(await execute('document.querySelector("[data-reference-edit] [name=title]").value'), "Other title");
  assert.deepEqual(await execute('db.cite.get("stored-key")'), original);
  await input("title", "Discarded edit");
  await cancel();
  await until('!document.querySelector("[data-reference-edit]")');
  assert.deepEqual(await execute('db.cite.get("stored-key")'), original);

  await edit();
  await input("year", "invalid");
  await save();
  await until('document.querySelector("[data-reference-edit] [role=alert]")');
  assert.deepEqual(await execute('db.cite.get("stored-key")'), original);
  await input("year", "2027");
  await input("title", "Updated research title");
  await input("doi", "10.1234/updated");
  await input("url", "https://publisher.example/updated");
  await execute(
    '(()=>{const input=document.querySelector(\'[data-reference-names="authors"] input\');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(input,"Alice");input.dispatchEvent(new Event("input",{bubbles:true}))})()',
  );
  await execute(
    "[...document.querySelectorAll('[data-reference-names=\"editors\"] button')].at(-1).click()",
  );
  await until(
    "document.querySelector('[data-reference-names=\"editors\"] input')",
  );
  await execute(
    '(()=>{const input=document.querySelector(\'[data-reference-names="editors"] input\');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(input,"Editorial Team");input.dispatchEvent(new Event("input",{bubbles:true}))})()',
  );
  await execute("window.suspendSave=true;window.failSave=true");
  await save();
  await until("window.finishSave");
  assert(
    await execute(
      'document.querySelector("[data-reference-edit] button[type=submit]").disabled',
    ),
  );
  await click('[data-reference-viewer] [data-slot="dialog-close"]');
  assert(await execute('!!document.querySelector("[data-reference-edit]")'));
  await execute("finishSave()");
  await until(
    'document.querySelector("[data-reference-edit] [role=alert]")?.textContent.includes("Fixture write failure")',
  );
  assert.equal(
    await execute(
      'document.querySelector("[data-reference-edit] [name=title]").value',
    ),
    "Updated research title",
  );
  assert.deepEqual(await execute('db.cite.get("stored-key")'), original);
  await execute("window.suspendSave=false;window.failSave=false");
  await save();
  await until(
    'savedCount===1&&!document.querySelector("[data-reference-edit]")',
  );
  await until(
    'document.querySelector("[data-citation-key=stored-key]").textContent.includes("Updated research title")',
  );
  await until(
    'document.querySelector("[data-reference-viewer]").textContent.includes("Updated research title")',
  );
  const stored = await execute('db.cite.get("stored-key")');
  assert(!stored.bib.includes("abstract"));
  assert.equal(stored.key, original.key);
  assert.equal(stored.documentId, original.documentId);
  for (const text of [
    "title = {Updated research title}",
    "customfield = {Keep this field}",
    "doi = {10.1234/updated}",
  ])
    assert(stored.bib.includes(text), stored.bib);
  assert(stored.bib.includes("Doe, Alice"));
  assert(stored.bib.includes("Editorial Team"));
  assert.equal(
    await execute(
      "document.querySelector('[data-reference-viewer] a[href=\"https://doi.org/10.1234/updated\"]').href",
    ),
    "https://doi.org/10.1234/updated",
  );
  await close();
  await open("stored-key");
  await until('document.querySelector("[data-reference-viewer]")');
  assert(
    !(await execute(
      'document.querySelector("[data-reference-viewer]").textContent.includes("Keep this abstract")',
    )),
  );

  // Keep the original editing snapshot even when live-query supplies a newer record.
  await edit();
  await input("title", "My stale title");
  await execute(
    '(async()=>db.cite.update("stored-key",{bib:(await db.cite.get("stored-key")).bib.replace("Updated research title","Concurrent title")}))()',
  );
  await until(
    'document.querySelector("[data-citation-key=stored-key]").textContent.includes("Concurrent title")',
  );
  await save();
  await until(
    'document.querySelector("[data-reference-edit] [role=alert]")?.textContent.includes("berubah di tempat lain")',
  );
  assert(
    (await execute('db.cite.get("stored-key")')).bib.includes(
      "Concurrent title",
    ),
  );
  await cancel();
  await edit();
  await execute(
    "document.documentElement.classList.add('dark');language('en')",
  );
  await screenshot("edit-dark.png");
  win.setSize(420, 740);
  await until("innerWidth===420");
  await screenshot("edit-narrow.png");
  assert(
    await execute(
      '(()=>{const el=document.querySelector("[data-reference-edit] button[type=submit]");const r=el.getBoundingClientRect();return r.bottom<=innerHeight&&r.right<=innerWidth&&r.top>=0})()',
    ),
  );
  await cancel();
  await close();
  await execute("showEdit('editor')");
  await until('document.querySelector("[data-citation-key=stored-key]")');
  await open("stored-key");
  await edit();
  await input("title", "Editor updated title");
  await save();
  await until(
    'savedCount===2&&!document.querySelector("[data-reference-edit]")',
  );
  await close();
  await execute("showEdit('snapshot')");
  await until('document.querySelector("[data-citation-key=stored-key]")');
  await open("stored-key");
  await until('document.querySelector("[data-reference-viewer]")');
  assert.equal(
    await execute(
      'document.querySelectorAll("[data-reference-edit-trigger]").length',
    ),
    0,
  );
  assert.deepEqual(errors, []);
  console.log(
    JSON.stringify({
      result: "PASS",
      scope:
        "editable library/editor fields, cancel, duplicate edit rejection, validation, real IndexedDB save/reopen and live updates, unchanged key/owner/custom metadata, pending-save close guard, failure/retry, stale edit conflict, read-only snapshot and dark/narrow layout",
      artifacts,
    }),
  );
};
