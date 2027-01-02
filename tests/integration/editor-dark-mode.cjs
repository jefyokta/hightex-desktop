// HIGHTEX_EDITOR_DARK_MODE=1 electron tests/integration/editor-pagination.cjs
const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { readFileSync, writeFileSync } = require("node:fs");
const { join } = require("node:path");
const { strToU8, strFromU8, zipSync, unzipSync } = require("fflate");
const { categoryFixtureFiles } = require("../helpers/category-archive.cjs");

function testArchive() {
  const files = categoryFixtureFiles();
  files["cv.html"] = strToU8('<section><div data-hxc-slot="profilePicture" style="width:128px;height:160px"></div><div data-hxc-slot="profileCv"></div></section>');
  files["section.html"] = strToU8('<section style="background-color:white;color:#111"><h1 style="border-bottom:1px solid black">Cover</h1></section>');
  const format = JSON.parse(strFromU8(files["format.json"]));
  files["format.json"] = strToU8(JSON.stringify({ ...format, presentation: "presentation.json" }));
  files["presentation.json"] = strToU8(JSON.stringify({
    paper: "A4", documentStyles: ["document.css"], templateStyles: ["templates.css"],
  }));
  files["templates.css"] = strToU8(`
    :where(.hxc-abbreviation-row) { display: flex; line-height: 29px }
    :where(.hxc-profile-picture) { width: 96px; height: 120px; object-fit: contain }
    :where(.csl-entry) { text-indent: -12px }
    .bibliography-warning { color: #974115 }
  `);
  files["document.css"] = strToU8(`
    p { color: black; text-indent: 9px; max-width: 470px }
    h2 { color: #2588ab; font-size: 19px }
    table p { font-size: 15px }
    table { max-width: 96% }
    td { border-bottom: 2px solid #2588ab }
    figcaption { width: 280px; text-align: left }
    .node-grid { font-size: 18px }
    .node-grid table { max-width: 230px }
    h1::before { content: "Bagian " }
    figcaption::before { content: "Contoh " }
    .foreword-signature { max-width: 240px }
    cite { color: #2588ab }
  `);
  const manifest = JSON.parse(strFromU8(files["manifest.json"]));
  manifest.assets.push("presentation.json", "document.css", "templates.css");
  files["manifest.json"] = strToU8(JSON.stringify(manifest));
  return zipSync(files);
}

// Exercise the same CSS in chapter variants without editing the fixture document.
async function checkVariants(execute) {
  const styles = await execute(`
    const {tableWidthBudget}=await import("/src/document-content/table-columns.ts");
    const digest=document.querySelector("[data-editor-canvas] #page").dataset.hxcPaper;
    const page=document.createElement("div");
    page.dataset.paginationSurface="";
    page.style.cssText="position:absolute;left:-10000px;--editor-content-width:520px";
    page.innerHTML='<div class="tiptap ProseMirror" data-editor-pagination="true">'+
      '<h1>Judul</h1><p>Isi</p><div class="tableWrapper node-grid"><table><tbody><tr><td>Grid</td></tr></tbody></table></div>'+
      '<figure data-type="imageFigure"><figcaption data-label="Gambar A.1">Foto</figcaption></figure></div>'+
      '<section class="document-template-content"><table class="foreword-signature"></table></section>';
    document.body.append(page);
    const style=(selector,pseudo)=>getComputedStyle(page.querySelector(selector),pseudo);
    const read=()=>{
      page.className="page static-chapter abstract abstract-en";
      const indent=style("p").textIndent;
      page.className="page attachment-chapter";
      return {indent, grid:style(".node-grid").fontSize, border:style("td").borderBottomWidth,
        budget:tableWidthBudget(page.querySelector(".node-grid table")),
        title:style("h1","::before").content, label:style("figcaption","::before").content,
        signature:style(".foreword-signature").maxWidth};
    };
    try {
      const defaults=read();
      page.dataset.hxcPaper=digest;
      page.querySelector("section").dataset.hxcTemplate=digest;
      return {defaults,custom:read()};
    } finally {page.remove()}
  `);
  assert.equal(styles.defaults.indent, "0px");
  assert.equal(styles.defaults.grid, "16px");
  assert.equal(styles.defaults.budget, 520);
  assert.equal(styles.defaults.border, "0px");
  assert.match(styles.defaults.title, /LAMPIRAN/);
  assert.match(styles.defaults.label, /Gambar A\.1/);
  assert.equal(styles.defaults.signature, "none");
  assert.deepEqual(styles.custom, {
    indent:"9px", grid:"18px", border:"2px", budget:230, title:'"Bagian "', label:'"Contoh "', signature:"240px",
  });
}

exports.run = async ({ execute, until, win, artifacts, editorPDFTest }) => {
  const path = process.env.HIGHTEX_EDITOR_DARK_ARCHIVE;
  const bytes = path ? readFileSync(path) : testArchive();
  const { categoryId, resourceVersion } = JSON.parse(strFromU8(unzipSync(bytes)["manifest.json"]));
  const digest = createHash("sha256").update(bytes).digest("hex");
  const ink = "rgb(229, 229, 229)", paper = "rgb(23, 23, 23)";
  const black = "rgb(0, 0, 0)", white = "rgb(255, 255, 255)";
  await execute(`
    await waitSaved();
    window.application={isDev:false};
    window.editor.sourceFile=async()=>undefined;
    const identity=${JSON.stringify({categoryId, resourceVersion, digest})};
    const bytes=Uint8Array.from(atob("${Buffer.from(bytes).toString("base64")}"), c=>c.charCodeAt(0));
    window.hightex.categoryPackage=async()=>({identity,bytes});
    window.hightex.latestCategoryFormat=async()=>({status:"ready",identity});
    window.hightex.holdCategoryFormat=async()=>{};
    window.hightex.onCategoryFormatChanged=()=>()=>{};
    window.hightex.pendingCategoryFormat=async()=>undefined;
    await db.documents.update("fixture",{category:String(identity.categoryId)});
    if (${!path}) {
      const {invalidateWorkspaceAuthorProfile}=await import('/src/utils/document-profile.ts');
      const canvas=document.createElement("canvas");
      canvas.width=canvas.height=32;
      canvas.getContext("2d").fillRect(0,0,32,32);
      const photo=await new Promise(resolve=>canvas.toBlob(resolve,"image/webp"));
      window.profile.picture=()=>photo.arrayBuffer();
      invalidateWorkspaceAuthorProfile();
      await db.aliases.put({key:"fixture.API",value:"Application Programming Interface",documentId:"fixture"});
      await db.cite.put({key:"source",bib:"@book{source,author={A. Writer},title={HXC Sample},year={2025}}"});
      await db.chapters.put({id:"fixture.2",content:[
        {type:"heading",attrs:{level:1},content:[{type:"text",text:"Sources"}]},
        {type:"paragraph",content:[{type:"cite",attrs:{cite:"source|missing"}}]},
      ]});
    }
    const chapter=await db.chapters.get("fixture.1");
    if (${!path}) chapter.content.push({type:"paragraph",content:[{type:"cite",attrs:{cite:"source"}}]});
    const note=p("Dark mode sample");
    note.content[0].marks=[{type:"note",attrs:{id:"sample-note",note:"Test"}}];
    chapter.content.splice(1,0,note,makeTable(${path ? 3 : 48}));
    await db.chapters.put(chapter);
    window.documentStyles=root=>{
      const style=selector=>root.ownerDocument.defaultView.getComputedStyle(root.querySelector(".tiptap "+selector));
      const table=root.querySelector(".tiptap[data-editor-pagination] table");
      const header=root.querySelector(".editor-pagination-repeat table");
      return {
        tablePercent:Math.round(100*table.offsetWidth/table.parentElement.offsetWidth),
        repeatedWidthMatches:header?.offsetWidth===table.offsetWidth,
        indent:style("p").textIndent, paragraph:style("p").maxWidth, heading:style("h2").fontSize,
        table:style("table").maxWidth, cell:style("td p").fontSize, border:style("td").borderBottomColor,
        caption:style("figcaption").width, align:style("figcaption").textAlign,
      };
    };
    window.palette=()=>{
      const root=document.querySelector("[data-editor-canvas] #page");
      const style=selector=>getComputedStyle(root.querySelector(selector));
      return {
        ink:style(".tiptap p").color,
        paper:style(".editor-pagination-sheet").backgroundColor,
        border:style(".tiptap th").borderBottomColor,
        accent:style(".tiptap h2").color,
        styles:${path ? "null" : "documentStyles(root)"},
        pages:root.querySelectorAll(".editor-pagination-sheet").length,
        height:root.getBoundingClientRect().height,
      };
    };
    mountApplication();
  `);
  await until("window.applicationEditor?.isEditable && document.querySelector('[data-editor-canvas] #page .editor-pagination-boundary')");
  const light = await execute("return palette()");
  if (!path) await checkVariants(execute);
  assert.equal(light.ink, black);
  assert.equal(light.paper, white);
  await execute(`
    window.beforeTheme=JSON.stringify(applicationEditor.getJSON());
    document.documentElement.classList.add('dark');
  `);
  const dark = await execute("return palette()");
  console.log({ light, dark, artifacts });
  if (!path) {
    assert.equal(await execute(`return getComputedStyle(document.querySelector("[data-editor-canvas] #page cite")).color`),
      "rgb(37, 136, 171)");
    assert.equal(light.accent, "rgb(37, 136, 171)");
    assert.deepEqual(light.styles, {
      indent:"9px", paragraph:"470px", heading:"19px", table:"96%", tablePercent:96, repeatedWidthMatches:true, cell:"15px",
      border:"rgb(37, 136, 171)", caption:"280px", align:"left",
    });
  }
  assert.deepEqual(dark, { ...light, ink, paper, border: ink, accent: light.accent === black ? ink : light.accent });
  assert.deepEqual(await execute(`
    const root=document.querySelector("[data-editor-canvas] #page");
    const note=getComputedStyle(root.querySelector(".editor-note"));
    return [note.color, note.mixBlendMode, getComputedStyle(root.querySelector("td p")).color,
      getComputedStyle(root.querySelector("figcaption")).color, beforeTheme===JSON.stringify(applicationEditor.getJSON())];
  `), [ink, "normal", ink, ink, true]);
  const shot = async name => {
    await execute("await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))");
    writeFileSync(join(artifacts, name + ".png"), (await win.webContents.capturePage()).toPNG());
  };
  await shot("dark-chapter");
  editorPDFTest?.connect(win.webContents.getURL());
  const pdf = await execute(`
    const {captureDocumentPDF}=await import("/src/document-export/capture.ts");
    const snapshot=await captureDocumentPDF(applicationEditor,AbortSignal.timeout(30000));
    if (window.editorPDFExperimental) await window.editorPDFExperimental.export(snapshot,crypto.randomUUID());
    const frame=document.createElement("iframe");
    try {
      await new Promise(resolve=>{frame.onload=resolve;frame.srcdoc=snapshot.html;document.body.append(frame)});
      const style=selector=>frame.contentWindow.getComputedStyle(frame.contentDocument.querySelector(selector));
      const readTemplates=()=>({
        row:style(".hxc-abbreviation-row").display, line:style(".hxc-abbreviation-row").lineHeight,
        photo:style(".hxc-profile-picture").objectFit, width:style(".hxc-profile-picture").width,
        indent:style(".csl-entry").textIndent, warning:style(".bibliography-warning").color,
      });
      const result={styles:${path ? "null" : 'documentStyles(frame.contentDocument.querySelector(".page.ch"))'},
        ink:style(".page .tiptap p").color,paper:style(".page").backgroundColor,
        border:style(".page th").borderBottomColor, cover:style(".document-template-page").backgroundColor,
        heading:style(".document-template-content").color};
      if (${!path}) {
        result.templates=readTemplates();
        frame.contentDocument.querySelectorAll("[data-hxc-template]").forEach(el=>el.removeAttribute("data-hxc-template"));
        result.defaults=readTemplates();
      }
      return result;
    } finally {frame.remove()}
  `);
  assert.deepEqual(pdf,{ styles:light.styles, ink:black, paper:white, border:black, cover:white, heading:black,
    ...(!path && {
      templates:{row:"flex",line:"29px",photo:"contain",width:"96px",indent:"-12px",warning:"rgb(151, 65, 21)"},
      defaults:{row:"contents",line:"24px",photo:"cover",width:"128px",indent:"-24px",warning:"rgb(185, 28, 28)"},
    }),
  });
  if (editorPDFTest) {
    const output = editorPDFTest.outputs.at(-1);
    const text = require("node:child_process").execFileSync("pdftotext", [output, "-"], {encoding:"utf8"});
    assert.match(text, /Dark mode sample/);
    if (!path) assert.match(text, /Contoh Hasil Pengujian/);
    console.log("PDF", output);
  }
  for (const section of path ? ["cover","toc","cv"] : ["cover","toc","toa","bibliography","cv"]) {
    await execute(`navigate("/document/fixture/${path && section === "cv" ? "cv" : "~" + section}")`);
    await until(`document.querySelector('[data-category-sheet="${section}"] .document-template-page')`);
    const colors = await execute(`
      const page=document.querySelector("[data-editor-canvas] .document-template-page");
      const body=page.querySelector(".document-template-content");
      const title=body.querySelector(".toc-dots") ?? body.querySelector("h1") ?? body.firstElementChild;
      return {paper:getComputedStyle(page).backgroundColor,ink:getComputedStyle(title).color,
        surface:getComputedStyle(body.firstElementChild).backgroundColor};
    `);
    console.log(section,colors);
    assert.equal(colors.paper,paper);
    assert.equal(colors.ink,ink);
    assert.notEqual(colors.surface,white);
    if (!path) {
      const checks = {
        toa: [".hxc-abbreviation-row", "lineHeight", pdf.templates.line],
        bibliography: [".bibliography-warning", "color", pdf.templates.warning],
        cv: [".hxc-profile-picture", "width", pdf.templates.width],
      };
      if (checks[section]) {
        const [selector, property, expected] = checks[section];
        assert.equal(await execute(`return getComputedStyle(document.querySelector('[data-category-sheet="${section}"] ${selector}')).${property}`), expected);
      }
    }
    await shot("dark-" + section);
  }
  await execute("document.documentElement.classList.remove('dark')");
  await until("document.querySelector('[data-editor-canvas] .document-template-page')");
  assert.equal(await execute("return getComputedStyle(document.querySelector('[data-editor-canvas] .document-template-page')).backgroundColor"),white);
  console.log("PASS dark editor and light print snapshot", pdf);
};
