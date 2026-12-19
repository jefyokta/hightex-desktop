// HIGHTEX_EDITOR_DARK_MODE=1 electron tests/integration/editor-pagination.cjs
const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { readFileSync, writeFileSync } = require("node:fs");
const { join } = require("node:path");
const { strToU8, strFromU8, zipSync, unzipSync } = require("fflate");
const { categoryFixtureFiles } = require("../helpers/category-archive.cjs");

function testArchive() {
  const files = categoryFixtureFiles();
  files["section.html"] = strToU8('<section style="background-color:white;color:#111"><h1 style="border-bottom:1px solid black">Cover</h1></section>');
  const format = JSON.parse(strFromU8(files["format.json"]));
  files["format.json"] = strToU8(JSON.stringify({ ...format, presentation: "presentation.json" }));
  files["presentation.json"] = strToU8(JSON.stringify({ paper: "A4", documentStyles: ["document.css"] }));
  files["document.css"] = strToU8("p { color: black } h2 { color: #2588ab }");
  const manifest = JSON.parse(strFromU8(files["manifest.json"]));
  manifest.assets.push("presentation.json", "document.css");
  files["manifest.json"] = strToU8(JSON.stringify(manifest));
  return zipSync(files);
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
    const chapter=await db.chapters.get("fixture.1");
    const note=p("Dark mode sample");
    note.content[0].marks=[{type:"note",attrs:{id:"sample-note",note:"Test"}}];
    chapter.content.splice(1,0,note,makeTable(3));
    await db.chapters.put(chapter);
    window.palette=()=>{
      const root=document.querySelector("[data-editor-canvas] #page");
      const style=selector=>getComputedStyle(root.querySelector(selector));
      return {
        ink:style(".tiptap p").color,
        paper:style(".editor-pagination-sheet").backgroundColor,
        border:style(".tiptap th").borderBottomColor,
        accent:style(".tiptap h2").color,
        pages:root.querySelectorAll(".editor-pagination-sheet").length,
        height:root.getBoundingClientRect().height,
      };
    };
    mountApplication();
  `);
  await until("window.applicationEditor?.isEditable && document.querySelector('[data-editor-canvas] #page .editor-pagination-boundary')");
  const light = await execute("return palette()");
  assert.equal(light.ink, black);
  assert.equal(light.paper, white);
  await execute(`
    window.beforeTheme=JSON.stringify(applicationEditor.getJSON());
    document.documentElement.classList.add('dark');
  `);
  const dark = await execute("return palette()");
  console.log({ light, dark, artifacts });
  if (!path) assert.equal(light.accent, "rgb(37, 136, 171)");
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
      return {ink:style(".page .tiptap p").color,paper:style(".page").backgroundColor,
        border:style(".page th").borderBottomColor, cover:style(".document-template-page").backgroundColor,
        heading:style(".document-template-content").color};
    } finally {frame.remove()}
  `);
  assert.deepEqual(pdf,{ ink:black, paper:white, border:black, cover:white, heading:black });
  if (editorPDFTest) {
    const output = editorPDFTest.outputs.at(-1);
    const text = require("node:child_process").execFileSync("pdftotext", [output, "-"], {encoding:"utf8"});
    assert.match(text, /Dark mode sample/);
    console.log("PDF", output);
  }
  for (const section of path ? ["cover","toc","cv"] : ["cover","toc"]) {
    await execute(`navigate("/document/fixture/${section === "cv" ? "cv" : "~" + section}")`);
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
    await shot("dark-" + section);
  }
  await execute("document.documentElement.classList.remove('dark')");
  await until("document.querySelector('[data-editor-canvas] .document-template-page')");
  assert.equal(await execute("return getComputedStyle(document.querySelector('[data-editor-canvas] .document-template-page')).backgroundColor"),white);
  console.log("PASS dark editor and light print snapshot", pdf);
};
