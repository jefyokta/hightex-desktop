// Only the new per-change navigation, using the existing isolated archive/caller setup.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

exports.run = async ({ execute, until, win, artifacts }) => {
  const report = { complete: false, checks: [], geometry: [] };
  const save = () =>
    fs.writeFileSync(
      path.join(artifacts, "change-navigation.json"),
      JSON.stringify(report, null, 2),
    );
  const check = (label) => {
    report.checks.push(label);
    save();
  };
  const next = () =>
    execute(`document.querySelector('[aria-label="Next change"]').click()`);
  const previous = () =>
    execute(`document.querySelector('[aria-label="Previous change"]').click()`);
  const selected = () =>
    execute(
      `document.querySelector('[data-comparison-change][aria-current=true]')?.dataset.comparisonChange`,
    );
  const focus = (text) =>
    until(
      `Array.from(document.querySelectorAll('[data-compare-current]')).some(element=>element.textContent.includes(${JSON.stringify(text)}))`,
    );
  const visible = async () => {
    await until(`(()=>{const dialog=document.querySelector('[data-tour="branch-comparison-dialog"]'),rect=dialog.getBoundingClientRect();if(rect.left<0||rect.right>innerWidth)return false;
return Array.from(document.querySelectorAll('[data-comparison-pane]')).filter(pane=>getComputedStyle(pane).display!=='none').every(pane=>{const target=pane.querySelector('[data-compare-current]'),viewport=pane.querySelector('[data-comparison-scroll]');if(!target)return true;const r=target.getBoundingClientRect(),v=viewport.getBoundingClientRect();return r.top>=v.top&&r.top<v.bottom&&r.bottom<=v.bottom})})()`);
    await execute(
      `Promise.all(document.getAnimations().filter(animation=>animation.effect.getTiming().iterations!==Infinity).map(animation=>animation.finished.catch(()=>{})))`,
    );
    await execute(
      `new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))`,
    );
  };
  const screenshot = async (name) => {
    await visible();
    report.geometry.push(
      await execute(
        `(()=>{const dialog=document.querySelector('[data-tour="branch-comparison-dialog"]').getBoundingClientRect();return {viewport:innerWidth,dialog:{left:dialog.left,right:dialog.right},panes:Array.from(document.querySelectorAll('[data-comparison-pane]')).map(pane=>({side:pane.dataset.comparisonPane,display:getComputedStyle(pane).display,scroll:pane.querySelector('[data-comparison-scroll]').scrollTop,current:pane.querySelector('[data-compare-current]')?.textContent}))}})()`,
      ),
    );
    save();
    fs.writeFileSync(
      path.join(artifacts, name),
      (await win.webContents.capturePage()).toPNG(),
    );
  };
  try {
    await focus("Branch paragraph");
    await visible();
    assert.equal(await selected(), "chapters:1");
    await execute(
      `window.retainedComparisonImages=Array.from(document.querySelectorAll('[data-comparison-side] img'))`,
    );
    await next();
    await focus("Branch ending");
    await visible();
    assert.equal(await selected(), "chapters:1");
    await execute(`document.querySelector('[data-comparison-mode=full]').click()`);
    await until(`document.querySelector('[data-comparison-scroll=main]').scrollTop>200 && document.querySelector('[data-comparison-scroll=branch]').scrollTop>200`);
    await focus("Branch ending");
    await visible();
    assert.equal(await execute(`document.querySelector('[data-comparison-progress]').textContent`), "2 / 7");
    assert.equal(
      await execute(
        `window.retainedComparisonImages.every((image,index)=>image===document.querySelectorAll('[data-comparison-side] img')[index])`,
      ),
      true,
    );
    await screenshot("change-branch-wide.png");
    await execute(`document.querySelector('[data-comparison-mode=focus]').click()`);
    await focus("Branch ending");
    await visible();
    await previous();
    await focus("Branch paragraph");
    await visible();
    assert.equal(await selected(), "chapters:1");
    check(
      "Existing arrows visit separate changes inside one long chapter in both directions; both versions scroll to the paired passage without rebuilding image DOM/resources",
    );
    await next();
    await focus("Branch ending");
    await next();
    await focus("Added inside chapter");
    assert.equal(await selected(), "chapters:2");
    win.setSize(620, 850);
    await until(`innerWidth===620`);
    await visible();
    await previous();
    await focus("Branch ending");
    await visible();
    assert.equal(await selected(), "chapters:1");
    await next();
    await focus("Added inside chapter");
    await visible();
    assert.equal(
      await execute(
        `getComputedStyle(document.querySelector('[data-comparison-pane=branch]')).display`,
      ),
      "flex",
    );
    assert.equal(
      await execute(
        `document.querySelectorAll('[data-comparison-pane=main] [data-compare-current]').length`,
      ),
      0,
    );
    await next();
    await focus("Removed inside chapter");
    await visible();
    assert.equal(await selected(), "chapters:2");
    assert.equal(
      await execute(
        `getComputedStyle(document.querySelector('[data-comparison-pane=main]')).display`,
      ),
      "flex",
    );
    assert.equal(
      await execute(
        `document.querySelectorAll('[data-comparison-pane=branch] [data-compare-current]').length`,
      ),
      0,
    );
    await screenshot("change-branch-narrow.png");
    await previous();
    await focus("Added inside chapter");
    await visible();
    assert.equal(
      await execute(
        `getComputedStyle(document.querySelector('[data-comparison-pane=branch]')).display`,
      ),
      "flex",
    );
    check(
      "Cross-chapter Previous returns to the final change; insertion/deletion stops retain unchanged context on the counterpart and automatically show the changed side on narrow windows",
    );
    await next();
    await focus("Removed inside chapter");
    await next();
    await focus("Removed chapter");
    assert.equal(await selected(), "chapters:3");
    await next();
    await focus("Added chapter");
    assert.equal(await selected(), "chapters:4");
    await next();
    await until(`document.querySelector('[data-comparison-value]')`);
    assert.equal(await selected(), "document:title");
    assert.equal(
      await execute(
        `document.querySelector('[aria-label="Next change"]').disabled`,
      ),
      true,
    );
    assert.equal(
      await execute(`window.capture().then(value=>value===window.original)`),
      true,
    );
    await execute(
      `document.querySelector('[data-tour=branch-comparison-dialog] [data-slot=dialog-close]').click()`,
    );
    await until(
      `!document.querySelector('[data-tour="branch-comparison-dialog"]')`,
    );
    await execute(`window.reopen()`);
    await focus("Branch paragraph");
    await visible();
    assert.equal(await selected(), "chapters:1");
    assert.equal(
      await execute(
        `document.querySelector('[aria-label="Previous change"]').disabled`,
      ),
      true,
    );
    check(
      "Whole added/removed chapters remain navigable; endpoints disable correctly, close/reopen resets focus and authored data stays unchanged",
    );
    await execute(
      `document.querySelector('[data-tour=branch-comparison-dialog] [data-slot=dialog-close]').click()`,
    );
    await until(
      `!document.querySelector('[data-tour="branch-comparison-dialog"]')`,
    );
    await execute(`window.openSubmissionCompare()`);
    await focus("Branch paragraph");
    win.setSize(1500, 1000);
    await until(`innerWidth===1500`);
    await visible();
    await next();
    await focus("Branch ending");
    await visible();
    assert.equal(await selected(), "chapters:1");
    await screenshot("change-submission-wide.png");
    await next();
    await focus("Added inside chapter");
    await next();
    await focus("Removed inside chapter");
    assert.equal(await selected(), "chapters:2");
    assert.equal(
      await execute(`window.capture().then(value=>value===window.original)`),
      true,
    );
    check(
      "Actual SubmissionComparisonDialog with verified archive adapters uses the same per-change navigation and preserves local sources; transport is a fixture",
    );
    report.complete = true;
    save();
    console.log("PASS comparison change navigation; artifacts:", artifacts);
  } catch (error) {
    report.failure = error.message;
    save();
    throw error;
  }
};
