const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { BrowserWindow } = require("electron");
const { execFileSync } = require("node:child_process");
const { categoryFixture } = require("../helpers/category-archive.cjs");

exports.run = async ({ execute, until, win, artifacts, editorPDFTest }) => {
  const report = {};
  const save = () =>
    fs.writeFileSync(
      path.join(artifacts, "category-updates.json"),
      JSON.stringify(report, null, 2),
    );
  let main;
  console.log("Category updates artifacts:", artifacts);
  try {
    if (process.env.HIGHTEX_CATEGORY_MANDATORY_ONLY) {
      const archive = Buffer.from(categoryFixture());
      const { createHash } = require("node:crypto");
      const { strFromU8, strToU8, unzipSync, zipSync } = require("fflate");
      const digest = createHash("sha256").update(archive).digest("hex");
      const files = unzipSync(archive);
      const manifest = JSON.parse(strFromU8(files["manifest.json"]));
      const format = JSON.parse(strFromU8(files["format.json"]));
      format.presentation = "presentation.json";
      files["format.json"] = strToU8(JSON.stringify(format));
      files["presentation.json"] = strToU8(JSON.stringify({ paper: "A4", documentStyles: ["document.css"] }));
      files["document.css"] = strToU8("p { color: rgb(18, 52, 86); }");
      manifest.assets.push("presentation.json", "document.css");
      files["manifest.json"] = strToU8(JSON.stringify({ ...manifest, resourceVersion: "1.1.0" }));
      const updated = Buffer.from(zipSync(files));
      const updatedDigest = createHash("sha256").update(updated).digest("hex");
      await execute(`
        await waitSaved();
        window.editor.sourceFile=async()=>undefined;
        window.application={isDev:false};
        const identity={categoryId:1,resourceVersion:'1.0.0',digest:${JSON.stringify(digest)}};
        const bytes=Uint8Array.from(atob(${JSON.stringify(archive.toString("base64"))}),code=>code.charCodeAt(0));
        const listeners=new Set();
        window.categoryRevision={identity,bytes};
        window.categoryPackages=new Map([[identity.digest,bytes]]);
        window.hightex.categoryPackage=async (digest,identity)=>({identity,bytes:window.categoryPackages.get(digest)});
        window.hightex.onCategoryPackageProgress=callback=>{listeners.add(callback);return()=>listeners.delete(callback)};
        window.hightex.latestCategoryFormat=async()=>{
          if(window.categoryRetryReady) return {status:'ready',identity:window.categoryRevision.identity};
          listeners.forEach(callback=>callback({identity,percent:42}));
          await new Promise(resolve=>{window.failCategoryTransfer=resolve});
          return {status:'blocked',identity,reason:'download'};
        };
        window.originalCategoryDocument=JSON.stringify(await db.documents.get('fixture'));
        window.originalCategoryChapters=JSON.stringify(await db.chapters.toArray());
        window.categoryListeners=new Set();
        window.hightex.holdCategoryFormat=async pin=>{window.heldCategory=pin};
        window.hightex.onCategoryFormatChanged=callback=>{categoryListeners.add(callback);return()=>categoryListeners.delete(callback)};
        window.hightex.pendingCategoryFormat=async(_category,previous)=>window.categoryRevision.identity.digest!==previous?.digest
          ?window.categoryRevision.identity:undefined;
        window.mountApplication('/document/fixture/1');
      `);
      await until(`document.querySelector('progress')?.value===42`);
      await execute(`await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))`);
      fs.writeFileSync(path.join(artifacts, "required-download.png"), (await win.webContents.capturePage()).toPNG());
      await execute(`failCategoryTransfer()`);
      await until(`document.querySelector('[role=alert]')?.textContent.includes('1.0.0')`);
      assert.equal(await execute(`return originalCategoryDocument===JSON.stringify(await db.documents.get('fixture')) &&
        originalCategoryChapters===JSON.stringify(await db.chapters.toArray())`), true);
      await execute(`await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))`);
      fs.writeFileSync(path.join(artifacts, "required-retry.png"), (await win.webContents.capturePage()).toPNG());
      await execute(`
        window.categoryRetryReady=true;
        document.querySelector('[role=alert]').parentElement.querySelector('button').click();
      `);
      await until(`applicationEditor?.isEditable&&applicationChapter()==='fixture.1'`);
      assert.equal(await execute(`return (await db.documents.get('fixture')).categoryFormat?.digest`), digest);
      await execute(`
        const identity={categoryId:1,resourceVersion:'1.1.0',digest:${JSON.stringify(updatedDigest)}};
        const bytes=Uint8Array.from(atob(${JSON.stringify(updated.toString("base64"))}),code=>code.charCodeAt(0));
        window.categoryRevision={identity,bytes};
        window.categoryPackages.set(identity.digest,bytes);
        for(const callback of categoryListeners)callback();
      `);
      await until(`[...document.querySelectorAll('button')].some(button=>button.textContent==='Save draft and reload')`);
      await execute(`
        [...document.querySelectorAll('button')].find(button=>button.textContent==='Later').click();
        navigate('/document/fixture/2');
      `);
      await until(`applicationEditor?.isEditable&&applicationChapter()==='fixture.2'`);
      assert.equal(await execute(`return heldCategory.digest`), digest);
      await execute(`navigate('/document/fixture/1')`);
      await until(`applicationEditor?.isEditable&&applicationChapter()==='fixture.1'`);
      await execute(`[...document.querySelectorAll('button')].find(button=>button.textContent==='Format version 1.1.0').click()`);
      await until(`[...document.querySelectorAll('button')].some(button=>button.textContent==='Save draft and reload')`);
      await execute(`
        applicationEditor.commands.insertContent('CATEGORYUPDATEBUFFER ');
        [...document.querySelectorAll('button')].find(button=>button.textContent==='Save draft and reload').click();
      `);
      await until(`applicationEditor?.isEditable &&
        (await db.documents.get('fixture')).categoryFormat?.digest===${JSON.stringify(updatedDigest)}`);
      assert.match(await execute(`return JSON.stringify((await db.chapters.get('fixture.1')).content)`), /CATEGORYUPDATEBUFFER/);
      await until(`getComputedStyle(applicationEditor.view.dom.querySelector('p')).color==='rgb(18, 52, 86)'`);
      const colors = await execute(`
        const { captureDocumentPDF } = await import('/src/document-export/capture.ts');
        const snapshot = await captureDocumentPDF(applicationEditor, AbortSignal.timeout(30000));
        const frame = document.createElement('iframe');
        frame.style.cssText = 'position:absolute;left:-2000px;width:1000px;height:1000px';
        try {
          await new Promise(resolve => {
            frame.onload = resolve;
            frame.srcdoc = snapshot.html;
            document.body.append(frame);
          });
          const chapter = frame.contentDocument.querySelector('[data-hxc-paper] .tiptap p');
          return {
            editor: getComputedStyle(applicationEditor.view.dom.querySelector('p')).color,
            pdf: frame.contentWindow.getComputedStyle(chapter).color,
          };
        } finally {
          frame.remove();
        }
      `);
      assert.equal(await execute(`return heldCategory.digest`), updatedDigest);
      assert.deepEqual(colors, { editor: "rgb(18, 52, 86)", pdf: "rgb(18, 52, 86)" });
      report.documentStyle = colors;
      await execute(`
        window.desktopUpdateChecks=0;
        window.updater={onStatus:()=>()=>{},check:async()=>{window.desktopUpdateChecks++}};
        window.hightex.latestCategoryFormat=async()=>({
          status:'blocked', identity:window.categoryRevision.identity,
          reason:'desktop-version', minDesktopVersion:'99.0.0'
        });
        window.mountApplication('/document/fixture/2');
      `);
      await until(`[...document.querySelectorAll('[role=alert]')].some(alert=>alert.textContent.includes('HighTex Desktop 99.0.0'))`);
      await execute(`
        const alert=[...document.querySelectorAll('[role=alert]')].find(alert=>alert.textContent.includes('HighTex Desktop 99.0.0'));
        alert.parentElement.querySelector('button').click();
      `);
      await until(`window.desktopUpdateChecks===1`);
      assert.equal(await execute(`return !!applicationEditor?.isEditable`), false);
      assert.match(await execute(`return JSON.stringify((await db.chapters.get('fixture.1')).content)`), /CATEGORYUPDATEBUFFER/);
      assert.deepEqual(await execute(`return errors`), []);
      report.complete = true;
      save();
      console.log("PASS mandatory category update, progress and retry:", artifacts);
      return;
    }
    await execute(`
      await waitSaved();window.editor.sourceFile=async()=>undefined;window.application={isDev:false};
      window.fixtureCategories=[
        {id:1,name:'Thesis',variant:'thesis',chapters:[{chapter:'1',title:'Chapter one'},{chapter:'2',title:'Thesis only'}]},
        {id:2,name:'Internship',variant:'intern',chapters:[{chapter:'1',title:'Chapter one'},{chapter:'3',title:'Internship only'}]},
        {id:3,name:'Proposal',variant:'proposal',chapters:[{chapter:'1',title:'Chapter one'},{chapter:'4',title:'Proposal only'}]}];
      window.hightex.categories=async()=>structuredClone(fixtureCategories);
      window.hightex.category=async id=>fixtureCategories.find(item=>String(item.id)===id);
      window.hightex.categoryFormats=async()=>structuredClone(fixtureCategories).map(category=>({category}));
      window.categoryListeners=new Set();window.hightex.onCategoriesChanged=callback=>{categoryListeners.add(callback);return()=>categoryListeners.delete(callback)};
      const h=(id,text)=>({type:'heading',attrs:{id,level:1},content:[{type:'text',text}]});
      await db.documents.update('fixture',{title:'INITIALTITLE',altTitle:'Initial English',config:{
        statementDate:new Date('2026-12-03'),validityDate:new Date('2026-12-03'),consentDate:new Date('2026-12-03'),
        kaprodi:{name:'Original head',nip:'OLD'},intern:{onsite_at:'COMPANYMARKER',validity:new Date('2026-12-03')}
      }});
      await db.chapters.bulkPut([
        {id:'fixture.1',content:[h('category-one','Chapter one'),p('CATEGORYCOMMON '+sentence.repeat(3))]},
        {id:'fixture.2',content:[h('category-two','Thesis only'),p('CATEGORYTHESIS')]},
        {id:'fixture.3',content:[h('category-three','Internship only'),p('CATEGORYINTERN')]},
        {id:'fixture.4',content:[h('category-four','Proposal only'),p('CATEGORYPROPOSAL')]},
        {id:'fixture.presentation',content:[h('category-presentation','LEMBAR PERSEMBAHAN'),p('CATEGORYPRESENTATION')]}
      ]);
      window.mountApplication('/document/fixture/1');
    `);
    await until(
      `applicationEditor?.isEditable&&applicationChapter()==='fixture.1'&&!applicationLayout()?.error&&!document.querySelector('[data-editor-pdf-export]')?.disabled`,
    );
    await execute(`
      const {Document}=await import('/src/editor/document/index.ts');
      const {mountDocumentSettingsProbe}=await import('/tests/helpers/document-settings-probe.tsx');
      window.staleCategoryDocument=Document.fromSnapshot(await db.documents.get('fixture'),fixtureCategories[0]);
      window.releaseSettings=mountDocumentSettingsProbe('fixture',()=>window.applicationEditor,settings=>window.categorySettings=settings);
      applicationEditor.commands.insertContent('UNDOMARKER ');await waitSaved();
      window.categoryBefore={editor:applicationEditor,source:JSON.stringify(applicationEditor.getJSON()),selection:JSON.stringify(applicationEditor.state.selection.toJSON()),history:JSON.stringify(historyDepth(applicationEditor)),chapters:JSON.stringify(await db.chapters.toArray())};
    `);
    await until(`categorySettings?.document&&!categorySettings.dirty`);
    const decide = async (accept) => {
      await until(`document.querySelector('[role=dialog]')?.textContent.includes('Change document category?')`);
      const text = await execute(`return document.querySelector('[role=dialog]').textContent`);
      await execute(`[...document.querySelectorAll('[role=dialog] button')].find(button=>button.textContent===${JSON.stringify(accept ? "Change and delete sections" : "Cancel")}).click()`);
      await until(`!categorySettings.saving && !document.querySelector('[role=dialog]')`);
      return text;
    };
    if (process.env.HIGHTEX_CATEGORY_CATALOG_ONLY) {
      await execute(`
        fixtureCategories[0].variant='intern';fixtureCategories[0].chapters=[fixtureCategories[0].chapters[0],fixtureCategories[1].chapters[1]];
        for(const callback of categoryListeners)callback();
      `);
      await until(
        `categorySettings.isIntern&&(await import('/src/editor/event/index.ts')).getEditorChapter(applicationEditor).document.category?.variant==='intern'`,
      );
      await until(
        `!(await import('/src/editor/pagination/state.ts')).paginationKey.getState(applicationEditor.state).numbering?.pending&&!document.querySelector('[data-editor-pdf-export]')?.disabled`,
      );
      report.catalog = await execute(`
        const {prepareDocumentExport}=await import('/src/document-export/source/prepare-document.ts');
        const input=await prepareDocumentExport('fixture',new AbortController().signal);
        const {getEditorChapter}=await import('/src/editor/event/index.ts');
        return {category:input.category.variant,id:(await db.documents.get('fixture')).category,
          chapters:getEditorChapter(applicationEditor).document.chapters.map(chapter=>chapter.getChapter()),
          owners:getEditorChapter(applicationEditor).document.chapters.every(chapter=>chapter.document===getEditorChapter(applicationEditor).document),
          source:categoryBefore.source===JSON.stringify(applicationEditor.getJSON()),sameEditor:categoryBefore.editor===applicationEditor,
          history:categoryBefore.history===JSON.stringify(historyDepth(applicationEditor)),stored:categoryBefore.chapters===JSON.stringify(await db.chapters.toArray()),errors};
      `);
      assert.equal(report.catalog.category, "intern");
      assert.equal(report.catalog.id, "1");
      assert.ok(report.catalog.chapters.includes("3"));
      assert.ok(
        !report.catalog.chapters.includes("2") &&
          !report.catalog.chapters.includes("presentation"),
      );
      for (const field of [
        "source",
        "sameEditor",
        "history",
        "stored",
        "owners",
      ])
        assert.equal(report.catalog[field], true, field);
      assert.deepEqual(report.catalog.errors, []);
      await execute(`releaseSettings()`);
      report.complete = true;
      save();
      console.log("PASS category catalog:", artifacts);
      return;
    }
    await execute(
      `categorySettings.update({title:'LOCALTITLE'});categorySettings.updateConfig({kaprodi:{name:'Local head',nip:'OLD'}})`,
    );
    await until(`categorySettings.dirty`);
    main = new BrowserWindow({
      show: false,
      webPreferences: { backgroundThrottling: false },
    });
    await main.loadURL(
      new URL(
        "/tests/helpers/category-metadata-window.html",
        win.webContents.getURL(),
      ).href,
    );
    if (process.env.HIGHTEX_CATEGORY_MAIN_UI_ONLY) {
      const run = (code) =>
        main.webContents.executeJavaScript(`(async()=>{${code}})()`);
      const wait = async (code) => {
        const deadline = Date.now() + 20000;
        while (!(await run(`return Boolean(${code})`))) {
          if (Date.now() > deadline)
            throw Error("Main details timeout: " + code);
          await new Promise((resolve) => setTimeout(resolve, 40));
        }
      };
      const categories = await execute(`return fixtureCategories`);
      await run(`
        window.errors=[];addEventListener('error',event=>errors.push(event.message));addEventListener('unhandledrejection',event=>errors.push(String(event.reason)));
        const config={language:'en',theme:'light',editor:{pagination:true}};
        window.config={ready:async()=>config,get:()=>config,onChange:()=>()=>{}};
        window.hightex={categoryFormats:async()=> (await window.hightex.categories()).map(category=>({category})), categories:async()=>${JSON.stringify(categories)}};
        const {mountCategoryDashboard}=await import('/tests/helpers/category-dashboard.tsx');mountCategoryDashboard();
      `);
      await wait(`document.querySelector('[data-tour="document-actions"]')`);
      const point = await run(
        `const box=document.querySelector('[data-tour="document-actions"]').getBoundingClientRect();return {x:Math.round(box.left+box.width/2),y:Math.round(box.top+box.height/2)}`,
      );
      main.show();
      main.webContents.focus();
      main.webContents.sendInputEvent({
        type: "mouseDown",
        ...point,
        button: "left",
        clickCount: 1,
      });
      main.webContents.sendInputEvent({
        type: "mouseUp",
        ...point,
        button: "left",
        clickCount: 1,
      });
      await wait(
        `Array.from(document.querySelectorAll('[role=menuitem]')).some(item=>item.textContent.trim()==='Edit document details')`,
      );
      await run(
        `Array.from(document.querySelectorAll('[role=menuitem]')).find(item=>item.textContent.trim()==='Edit document details').click()`,
      );
      await wait(`document.querySelector('[role=dialog] form textarea')`);
      await run(
        `const input=document.querySelector('[role=dialog] form textarea');Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(input,'MAINEDITTITLE');input.dispatchEvent(new Event('input',{bubbles:true}))`,
      );
      await execute(`void categorySettings.selectCategory('2')`);
      assert.match(await decide(false), /Thesis only/);
      assert.equal(await execute(`return categoryBefore.chapters===JSON.stringify(await db.chapters.toArray())`), true);
      await execute(`void categorySettings.selectCategory('2')`);
      await decide(true);
      await until(`applicationEditor?.isEditable && applicationChapter()==='fixture.1'`);
      assert.equal(await execute(`return !!(await db.chapters.get('fixture.2'))`), false);
      await until(`categorySettings.document.category==='2'`);
      await execute(`await categorySettings.save()`);
      await wait(`document.querySelector('[data-document-dialog] [role=combobox]')?.value==='2'`);
      assert.equal(
        await run(
          `return document.querySelector('[role=dialog] form textarea').value`,
        ),
        "MAINEDITTITLE",
      );
      await run(`document.querySelector('[role=dialog] form').requestSubmit()`);
      await wait(`!document.querySelector('[role=dialog]')`);
      report.mainDetails =
        await execute(`const data=await db.documents.get('fixture');return {title:data.title,category:data.category,
        source:categoryBefore.source===JSON.stringify(applicationEditor.getJSON()),errors};`);
      assert.deepEqual(report.mainDetails, {
        title: "MAINEDITTITLE",
        category: "2",
        source: true,
        errors: [],
      });
      await until(
        `categorySettings.document.title==='MAINEDITTITLE'&&categorySettings.document.category==='2'&&!categorySettings.dirty`,
      );
      assert.deepEqual(await run(`return errors`), []);
      fs.writeFileSync(
        path.join(artifacts, "category-main-details.png"),
        (await main.webContents.capturePage()).toPNG(),
      );
      await execute(`releaseSettings()`);
      report.complete = true;
      save();
      console.log("PASS category main details:", artifacts);
      return;
    }
    await main.webContents
      .executeJavaScript(`(async()=>{while(!window.metadataReady)await new Promise(resolve=>setTimeout(resolve,20));
      const current=await metadataDB.documents.get('fixture');await metadataDB.updateDocument({...current,category:'2',altTitle:'REMOTEENGLISH',
        keywords:{indonesian:['REMOTEKEYWORD'],english:[]},config:{...current.config,kaprodi:{name:'Remote head',nip:'NEW'}}});
    })()`);
    await until(
      `categorySettings.document.category==='2'&&categorySettings.document.config.kaprodi.nip==='NEW'&&applicationEditor&&(await import('/src/editor/event/index.ts')).getEditorChapter(applicationEditor).document.category?.variant==='intern'`,
    );
    report.external =
      await execute(`return {category:categorySettings.document.category,title:categorySettings.document.title,
      altTitle:categorySettings.document.altTitle,head:categorySettings.document.config.kaprodi,isIntern:categorySettings.isIntern,
      sameEditor:categoryBefore.editor===applicationEditor,source:categoryBefore.source===JSON.stringify(applicationEditor.getJSON()),
      selection:categoryBefore.selection===JSON.stringify(applicationEditor.state.selection.toJSON()),history:categoryBefore.history===JSON.stringify(historyDepth(applicationEditor)),
      chapters:categoryBefore.chapters===JSON.stringify(await db.chapters.toArray())};`);
    assert.deepEqual(report.external, {
      category: "2",
      title: "LOCALTITLE",
      altTitle: "REMOTEENGLISH",
      head: { name: "Local head", nip: "NEW" },
      isIntern: true,
      sameEditor: true,
      source: true,
      selection: true,
      history: true,
      chapters: true,
    });
    save();
    await execute(`await categorySettings.save()`);
    await until(
      `!categorySettings.dirty&&(await db.documents.get('fixture')).category==='2'`,
    );
    report.saved = await execute(
      `const data=await db.documents.get('fixture');return {title:data.title,category:data.category,head:data.config.kaprodi,keywords:data.keywords.indonesian}`,
    );
    assert.deepEqual(report.saved, {
      title: "LOCALTITLE",
      category: "2",
      head: { name: "Local head", nip: "NEW" },
      keywords: ["REMOTEKEYWORD"],
    });
    const capture = async () =>
      execute(`
      const {captureDocumentPDF}=await import('/src/document-export/capture.ts');
      const task=new AbortController(),timer=setTimeout(()=>task.abort(Error('Category capture deadline')),30000);
      try{window.categorySnapshot=await captureDocumentPDF(applicationEditor,task.signal);return {
        sections:categorySnapshot.sections,presentation:categorySnapshot.presentation,sourceHash:categorySnapshot.sourceHash,
        hasCompany:categorySnapshot.html.includes('COMPANYMARKER'),hasUniv:categorySnapshot.html.includes('univ-consent'),hasCompanySheet:categorySnapshot.html.includes('company-consent')};
      }finally{clearTimeout(timer)}
    `);
    await until(
      `!document.querySelector('[data-editor-pdf-export]')?.disabled`,
    );
    const internship = await capture();
    assert.ok(
      internship.hasCompany && internship.hasUniv && internship.hasCompanySheet,
    );
    assert.ok(internship.sections.some((section) => section.id === "3"));
    assert.ok(
      !internship.sections.some((section) =>
        ["2", "4", "presentation"].includes(section.id),
      ),
    );
    report.internship = { sections: internship.sections };
    save();
    const frozen = await execute(`
      const {prepareDocumentExport}=await import('/src/document-export/source/prepare-document.ts');
      const input=await prepareDocumentExport(staleCategoryDocument,new AbortController().signal);
      return {category:input.category.variant,chapters:input.model.chapters.map(chapter=>chapter.id)};
    `);
    assert.equal(frozen.category, "intern");
    assert.ok(frozen.chapters.includes("3"));
    assert.ok(!frozen.chapters.includes("2"));
    report.frozen = frozen;
    editorPDFTest.connect(win.webContents.getURL());
    await execute(
      `await window.editorPDFExperimental.export(categorySnapshot,crypto.randomUUID())`,
    );
    const internFile = editorPDFTest.outputs.at(-1);
    const internText = execFileSync("pdftotext", ["-layout", internFile, "-"], {
      encoding: "utf8",
    });
    for (const marker of [
      "LOCALTITLE",
      "COMPANYMARKER",
      "CATEGORYINTERN",
      "UNDOMARKER",
    ])
      assert.ok(internText.includes(marker), marker);
    for (const marker of [
      "CATEGORYTHESIS",
      "CATEGORYPROPOSAL",
      "CATEGORYPRESENTATION",
    ])
      assert.ok(!internText.includes(marker), marker);
    report.internship.pdf = internFile;
    save();
    // The settings owner changes back out of Internship without discarding its saved details.
    await execute(`void categorySettings.selectCategory('3')`);
    await decide(true);
    await until(`applicationEditor?.isEditable && applicationChapter()==='fixture.1'`);
    await until(
      `categorySettings.document.category==='3'&&!categorySettings.isIntern`,
    );
    await execute(`await categorySettings.save()`);
    await until(
      `!categorySettings.dirty&&(await db.documents.get('fixture')).category==='3'&&(await import('/src/editor/event/index.ts')).getEditorChapter(applicationEditor).document.category?.variant==='proposal'&&!document.querySelector('[data-editor-pdf-export]')?.disabled`,
    );
    const proposal = await capture();
    assert.ok(!proposal.hasUniv && !proposal.hasCompanySheet);
    assert.ok(proposal.sections.some((section) => section.id === "4"));
    assert.ok(
      !proposal.sections.some((section) => ["2", "3"].includes(section.id)),
    );
    await execute(
      `await window.editorPDFExperimental.export(categorySnapshot,crypto.randomUUID())`,
    );
    const proposalFile = editorPDFTest.outputs.at(-1);
    const proposalText = execFileSync(
      "pdftotext",
      ["-layout", proposalFile, "-"],
      { encoding: "utf8" },
    );
    assert.ok(proposalText.includes("CATEGORYPROPOSAL"));
    assert.ok(!proposalText.includes("CATEGORYINTERN"));
    report.proposal = {
      sections: proposal.sections,
      pdf: proposalFile,
      internFieldsHidden: true,
    };
    save();
    // Cancelling removal of the active chapter keeps its editor, selection and history.
    await execute(`window.navigate('/document/fixture/presentation')`);
    await until(
      `applicationEditor?.isEditable&&applicationChapter()==='fixture.presentation'&&!document.querySelector('[data-editor-pdf-export]')?.disabled`,
    );
    await execute(
      `window.excludedBefore={editor:applicationEditor,source:JSON.stringify(applicationEditor.getJSON()),history:JSON.stringify(historyDepth(applicationEditor))};categorySettings.selectCategory('2')`,
    );
    assert.match(await decide(false), /presentation/);
    await until(`categorySettings.document.category==='3' && applicationEditor?.isEditable`);
    report.excluded =
      await execute(`return {sameEditor:excludedBefore.editor===applicationEditor,source:excludedBefore.source===JSON.stringify(applicationEditor.getJSON()),
      history:excludedBefore.history===JSON.stringify(historyDepth(applicationEditor)),hint:document.querySelector('[data-document-numbering-status]')?.textContent,errors}`);
    assert.equal(report.excluded.sameEditor, true);
    assert.equal(report.excluded.source, true);
    assert.equal(report.excluded.history, true);
    assert.equal(await execute(`return !!(await db.chapters.get("fixture.presentation"))`), true);
    assert.deepEqual(report.excluded.errors, []);
    await execute(`releaseSettings()`);
    report.complete = true;
    save();
    console.log("PASS category updates:", artifacts);
  } catch (error) {
    report.failure = error.stack;
    save();
    throw error;
  } finally {
    if (main && !main.isDestroyed()) main.destroy();
  }
};
