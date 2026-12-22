// New presentation checks only; uses branch-comparison.cjs's existing isolated archive setup.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

exports.run = async ({ execute, until, win, artifacts }) => {
  const report = { complete: false, checks: [], geometry: [] };
  const save = () =>
    fs.writeFileSync(
      path.join(artifacts, "simple-comparison.json"),
      JSON.stringify(report, null, 2),
    );
  const check = (label) => {
    report.checks.push(label);
    save();
  };
  const settled = async (stage) => {
    await execute(
      `Promise.all(document.getAnimations().filter(animation=>animation.effect.getTiming().iterations!==Infinity).map(animation=>animation.finished.catch(()=>{})))`,
    );
    await until(
      `(()=>{const dialog=document.querySelector('[data-tour="branch-comparison-dialog"]'),rect=dialog.getBoundingClientRect();return rect.left>=0&&rect.right<=innerWidth&&Array.from(document.querySelectorAll('[data-comparison-pane]')).filter(pane=>getComputedStyle(pane).display!=='none').every(pane=>{const paper=pane.querySelector('.page');return !paper||paper.getBoundingClientRect().width<=pane.getBoundingClientRect().width})})()`,
    );
    await execute(
      `new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))`,
    );
    const geometry = await execute(
      `(()=>{const dialog=document.querySelector('[data-tour="branch-comparison-dialog"]'),rect=dialog.getBoundingClientRect();return {viewport:[innerWidth,innerHeight],rect:{left:rect.left,right:rect.right,width:rect.width},panes:Array.from(document.querySelectorAll('[data-comparison-pane]')).map(pane=>({side:pane.dataset.comparisonPane,display:getComputedStyle(pane).display,width:pane.getBoundingClientRect().width,paper:pane.querySelector('.page')?.getBoundingClientRect().width}))}})()`,
    );
    report.geometry.push({ stage, ...geometry });
    save();
  };
  try {
    const progress = () => execute(`document.querySelector('[data-comparison-progress]').textContent`);
    const search = (query) => execute(`(()=>{
      const input = document.querySelector('[data-comparison-search]');
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, ${JSON.stringify(query)});
      input.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
    const shortcut = (key) => execute(`document.querySelector('[role=dialog]').dispatchEvent(new KeyboardEvent('keydown', { key: '${key}', altKey: true, bubbles: true }))`);
    const capture = async (width, name) => {
      win.setSize(width, 850);
      await until(`innerWidth===${width}`);
      await settled(name);
      fs.writeFileSync(path.join(artifacts, name + ".png"), (await win.webContents.capturePage()).toPNG());
    };
    const checkWords = async () => {
      assert.deepEqual(await execute(`Array.from(document.querySelectorAll('[data-compare-current] strong [data-compare-text]'),n=>[n.tagName,n.textContent])`),
        [["DEL","Main"],["INS","Branch"]]);
      assert.equal(await execute(`document.querySelectorAll('[data-compare-current] [data-compare-object]').length`), 0);
      assert.equal(await execute(`getComputedStyle(document.querySelector('[data-compare-inline]')).backgroundColor`), "rgba(0, 0, 0, 0)");
    };
    await checkWords();
    assert.equal(await progress(), "1 / 5");
    assert.equal(await execute(`document.querySelector('[data-comparison-change][aria-current=true]').title`), "Chapter 1 · Pendahuluan");
    assert.equal(await execute(`document.querySelectorAll('[data-comparison-change]').length`), 5);
    assert.equal(await execute(`document.querySelectorAll('[data-comparison-side=main] .tiptap > :not([data-compare-hidden])').length`), 3);
    assert.equal(await execute(`document.querySelectorAll('[data-comparison-entry] [contenteditable=true]').length`), 0);
    assert.equal(await execute(`document.querySelectorAll('[data-compare-change]').length`), 2);
    await capture(1440, "simple-branch-wide");
    await capture(1024, "simple-branch-medium");
    await execute(`document.documentElement.classList.add('dark')`);
    await capture(1024, "simple-branch-dark");
    await execute(`document.documentElement.classList.remove('dark')`);
    check("Default view shows changed blocks with one neighbor on either side, chapter titles and metadata");
    await search("SAME words");
    await until(`document.querySelector('[data-comparison-entry]').ariaLabel==='Chapter 2'`);
    assert.equal(await progress(), "1 / 1");
    assert.deepEqual(await execute(`Array.from(document.querySelectorAll('[data-compare-text=format]'),n=>n.textContent)`),
      ["Same words","Same words"]);
    await search("unknown term");
    await until(`!document.querySelector('[data-comparison-pane]')`);
    assert.equal(await progress(), "0 / 0");
    await execute(`document.querySelector('[data-comparison-entry] > div:last-child button').click()`);
    await until(`document.querySelector('[data-comparison-progress]').textContent==='1 / 5'`);
    await execute(`document.querySelector('[data-comparison-count=removed]').click()`);
    await until(`document.querySelector('[data-comparison-entry]').ariaLabel==='Chapter 3'`);
    assert.equal(await progress(), "1 / 1");
    assert.equal(await execute(`document.querySelector('[data-comparison-absent]').textContent.includes('absent')`), true);
    await execute(`document.querySelector('[data-comparison-count=removed]').click()`);
    await until(`document.querySelector('[data-comparison-progress]').textContent==='1 / 5'`);
    await shortcut("ArrowDown");
    await until(`document.querySelector('[data-comparison-entry]').ariaLabel==='Chapter 2'`);
    await shortcut("ArrowUp");
    await until(`document.querySelector('[data-comparison-entry]').ariaLabel.includes('Pendahuluan')`);
    await execute(`document.querySelector('[aria-label="Next change"]').click()`);
    await until(`document.querySelector('[data-comparison-entry]').ariaLabel==='Chapter 2'`);
    check("Search, reset, status filters, shortcuts and progress use the same navigable changes");
    await capture(390, "simple-branch-small");
    await execute(`document.querySelector('[data-comparison-menu]').click()`);
    await until(`document.querySelector('[data-comparison-navigation]').offsetWidth>0`);
    await capture(390, "simple-branch-panel");
    await execute(`document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }))`);
    await until(`document.activeElement.matches('[data-comparison-menu]')`);
    await execute(`document.querySelector('[data-comparison-menu]').click()`);
    await until(`document.querySelector('[data-comparison-navigation]').offsetWidth>0`);
    await execute(`document.querySelector('[data-comparison-change][aria-current=true]').click()`);
    await until(`document.querySelector('[data-comparison-entry]').offsetWidth>0`);
    await execute(`document.querySelectorAll('[data-comparison-side-picker] button')[1].click()`);
    win.setSize(620, 850);
    await until(`innerWidth===620`);
    assert.equal(
      await execute(
        `getComputedStyle(document.querySelector('[data-comparison-pane=main]')).display`,
      ),
      "none",
    );
    assert.notEqual(
      await execute(
        `getComputedStyle(document.querySelector('[data-comparison-pane=branch]')).display`,
      ),
      "none",
    );
    await execute(
      `document.querySelector('[data-comparison-side-picker] button').click()`,
    );
    await until(
      `getComputedStyle(document.querySelector('[data-comparison-pane=main]')).display!=='none'`,
    );
    assert.equal(
      await execute(
        `getComputedStyle(document.querySelector('[data-comparison-pane=branch]')).display`,
      ),
      "none",
    );
    assert.equal(
      await execute(
        `document.querySelector('[data-tour="branch-comparison-dialog"]').scrollWidth > document.querySelector('[data-tour="branch-comparison-dialog"]').clientWidth`,
      ),
      false,
    );
    await settled("branch-narrow");
    await win.webContents
      .capturePage()
      .then((image) =>
        fs.writeFileSync(
          path.join(artifacts, "simple-branch-narrow.png"),
          image.toPNG(),
        ),
      );
    await execute(
      `document.querySelector('[aria-label="Next change"]').click()`,
    );
    await until(
      `document.querySelector('[data-comparison-change][aria-current=true]')?.dataset.comparisonChange==='chapters:3' && getComputedStyle(document.querySelector('[data-comparison-pane=main]')).display!=='none'`,
    );
    assert.equal(
      await execute(
        `document.querySelector('[data-comparison-pane=main]').textContent.includes('Removed chapter')`,
      ),
      true,
    );
    await execute(
      `document.querySelector('[aria-label="Next change"]').click()`,
    );
    await until(
      `document.querySelector('[data-comparison-change][aria-current=true]')?.dataset.comparisonChange==='chapters:4' && getComputedStyle(document.querySelector('[data-comparison-pane=branch]')).display!=='none'`,
    );
    assert.equal(
      await execute(
        `document.querySelector('[data-comparison-pane=branch]').textContent.includes('Added chapter')`,
      ),
      true,
    );
    assert.equal(
      await execute(`window.capture().then(value=>value===window.original)`),
      true,
    );
    check(
      "A narrow viewport shows one document with a clear two-version switch; source remains unchanged",
    );
    await execute(
      `Array.from(document.querySelectorAll('[data-tour=branch-comparison-dialog] [data-slot=dialog-close]')).find(button=>button.textContent==='Close').click()`,
    );
    await until(
      `!document.querySelector('[data-tour="branch-comparison-dialog"]')`,
    );
    await execute(`window.openSubmissionCompare()`);
    await until(
      `document.querySelectorAll('[data-comparison-side] .tiptap table').length===2`,
    );
    assert.equal(
      await execute(
        `Boolean(document.querySelector('[data-comparison-detail-summary]'))`,
      ),
      false,
    );
    assert.equal(
      await execute(
        `Array.from(document.querySelectorAll('[data-comparison-side-picker] button')).map(button=>button.textContent).some(text=>text.includes('#1'))`,
      ),
      true,
    );
    assert.equal(
      await execute(
        `document.querySelector('[data-comparison-pane=branch] strong').textContent`,
      ),
      "Branch paragraph ",
    );
    win.setSize(1500, 1000);
    await until(`innerWidth>1024`);
    assert.notEqual(
      await execute(
        `getComputedStyle(document.querySelector('[data-comparison-pane=main]')).display`,
      ),
      "none",
    );
    assert.notEqual(
      await execute(
        `getComputedStyle(document.querySelector('[data-comparison-pane=branch]')).display`,
      ),
      "none",
    );
    await settled("submission-wide");
    await checkWords();
    await win.webContents
      .capturePage()
      .then((image) =>
        fs.writeFileSync(
          path.join(artifacts, "simple-submission-wide.png"),
          image.toPNG(),
        ),
      );
    assert.equal(
      await execute(`window.capture().then(value=>value===window.original)`),
      true,
    );
    check(
      "Submission compare reuses the same presentation with authenticated snapshot adapters and caller-provided labels; no local source is imported or changed",
    );
    await execute(`window.previewComparison('identical')`);
    await until(
      `document.querySelector('[data-comparison-entry] [role=status]')?.textContent==='No differences.'`,
    );
    assert.equal(
      await execute(
        `document.querySelectorAll('[data-comparison-side] .tiptap table').length`,
      ),
      2,
    );
    assert.equal(
      await execute(
        `document.querySelectorAll('[data-compare-change]').length`,
      ),
      0,
    );
    assert.equal(
      await execute(
        `document.querySelector('[aria-label="Next change"]').disabled`,
      ),
      true,
    );
    await execute(`window.previewComparison('metadata')`);
    await until(`document.querySelector('[data-comparison-pane=branch] [data-comparison-value]')?.textContent==='Changed title'`);
    assert.equal(await progress(), "1 / 1");
    assert.equal(await execute(`document.querySelector('[data-comparison-entry]').ariaLabel`), "Document title");
    assert.equal(await execute(`document.querySelector('[data-comparison-entry] pre').offsetWidth`), 0);
    await execute(`document.querySelector('[data-comparison-pane=branch] button').click()`);
    await until(`document.querySelector('[data-comparison-pane=branch] pre').offsetWidth>0`);
    await execute(`window.previewComparison('empty-metadata')`);
    await until(`document.querySelector('[data-comparison-pane=branch] [data-comparison-value]')?.textContent==='Changed title'`);
    check(
      "Identical documents remain readable with a clear no-differences status; metadata-only changes remain discoverable even with no chapters",
    );
    await execute(`window.previewComparison('assets')`);
    await until(`document.querySelector('[data-comparison-change^="images:"]')`);
    await execute(`document.querySelector('[data-comparison-change^="images:"]').click()`);
    await until(`document.querySelector('[data-comparison-pane=main] img')?.naturalWidth===320`);
    assert.equal(await execute(`document.querySelector('[data-comparison-entry]').ariaLabel`), "Image 1");
    await execute(`document.querySelector('[data-comparison-change^="profilePicture:"]').click()`);
    await until(`document.querySelector('[data-comparison-pane=branch] img')?.naturalWidth===320`);
    await execute(`document.querySelector('[data-comparison-change="references:example"]').click()`);
    await until(`document.querySelector('[data-comparison-entry]').ariaLabel==='Visible Book'`);
    assert.equal(await execute(`document.querySelector('[data-comparison-pane=branch] [data-comparison-value]').textContent.includes('2026')`), true);
    await capture(1440, "simple-reference");
    await execute(`window.previewComparison('objects')`);
    await until(`document.querySelectorAll('[data-comparison-side] [data-compare-current]').length===2`);
    assert.equal(await execute(`document.querySelectorAll('cite[data-compare-object],[data-variable][data-compare-object]').length`), 4);
    assert.equal(await execute(`document.querySelectorAll('[data-compare-text]').length`), 0);
    assert.equal(await execute(`document.body.textContent.includes('Formatting or structure changed')`), false);
    check("Citation and variable edits highlight the objects without changing surrounding words");
    await execute(`window.previewComparison('complex')`);
    await until(`document.querySelectorAll('[data-comparison-side=branch] [data-compare-current]').length===5`);
    assert.deepEqual(await execute(`Array.from(document.querySelectorAll('[data-comparison-side=branch] [data-compare-text]'),n=>n.textContent)`),
      ["revisi","terbaru","Grup","baru"]);
    assert.equal(await execute(`document.querySelectorAll('[data-comparison-side=branch] [data-compare-object=added]').length`), 3);
    assert.equal(await execute(`document.querySelectorAll('[data-compare-object] .katex [data-compare-text]').length`), 0);
    assert.equal(await execute(`document.querySelectorAll('[data-math-inline][data-compare-object] .katex').length`), 2);
    await capture(390, "simple-complex");
    assert.equal(await execute(`document.querySelector('[data-comparison-scroll=branch]').scrollWidth<=document.querySelector('[data-comparison-scroll=branch]').clientWidth`), true);
    check("Inline words, intact math and image objects fit the shared comparison");
    await execute(`window.previewComparison('long-word')`);
    await until(`document.querySelector('[data-comparison-side=branch] ins')?.textContent==='revision'`);
    const inView = `(()=>{const panel=document.querySelector('[data-comparison-scroll=branch]');
      const mark=panel.querySelector('ins').getBoundingClientRect(), box=panel.getBoundingClientRect();
      return panel.scrollTop>0 && mark.top>=box.top && mark.bottom<=box.bottom})()`;
    await until(inView);
    await capture(390, "focused-word");
    await execute(`document.querySelector('[data-comparison-mode=full]').click()`);
    await until(`document.querySelector('[data-comparison-mode=full]').getAttribute('aria-pressed')==='true'`);
    await until(inView);
    check("Both views reveal the changed word near the end of a long paragraph");
    await execute(`window.previewComparison('mixed-words')`);
    await until(`document.querySelector('[data-comparison-side=branch] ins')?.textContent==='new'`);
    const original = '[data-comparison-side=main] [data-compare-current]';
    assert.equal(await execute(`document.querySelector('${original} [data-compare-anchor]')?.previousSibling?.textContent`), "Long ");
    assert.equal(await execute(`document.querySelector('${original} del')?.textContent`), "paragraph");
    check("An early insertion keeps the paired position even with a later replacement");
    await execute(`window.previewComparison('loading')`);
    await until(
      `Array.from(document.querySelectorAll('[role=status]')).some(item=>item.textContent==='Comparing documents…')`,
    );
    assert.equal(
      await execute(
        `document.querySelectorAll('[data-comparison-entry]').length`,
      ),
      0,
    );
    await execute(`window.previewComparison('failed')`);
    await until(`document.querySelector('[role=alert]')`);
    await execute(`document.querySelector('[role=alert] button').click()`);
    await until(
      `document.querySelector('[data-comparison-entry] [role=status]')?.textContent==='No differences.'`,
    );
    assert.equal(
      await execute(`window.capture().then(value=>value===window.original)`),
      true,
    );
    check(
      "Loading and failure states remain clear; retry restores the documents without writing source",
    );
    report.complete = true;
    save();
    console.log("PASS simple shared comparison; artifacts:", artifacts);
  } catch (error) {
    report.failure = error.message;
    save();
    throw error;
  }
};
