const assert = require("node:assert/strict");

module.exports = async function reviewDiagnostic({ execute, until }, key) {
  await until("document.querySelector('[data-editor-layout-status=warning]')");
  await execute("document.querySelector('[data-editor-layout-status=warning]').click()");
  await until("document.querySelector('[data-layout-issues] [data-pagination-diagnostics]')");
  const opened = await execute(`
    const dialog = document.querySelector('[data-layout-issues]');
    const panel = dialog.querySelector('[data-pagination-diagnostics]');
    const hidden = !dialog.innerText.includes(${JSON.stringify(key)});
    for (const row of panel.querySelectorAll('li')) {
      const trigger = row.querySelector('[data-slot=collapsible-trigger]');
      trigger.click();
      await new Promise(requestAnimationFrame);
      if (row.textContent.includes(${JSON.stringify(key)})) {
        return {
          hidden,
          expanded: trigger.getAttribute('aria-expanded') === 'true',
          fits: panel.scrollWidth <= panel.clientWidth && dialog.scrollWidth <= dialog.clientWidth,
        };
      }
      trigger.click();
    }
  `);
  assert.ok(opened && Object.values(opened).every(Boolean));
  await execute(`
    const panel = document.querySelector('[data-layout-issues] [data-pagination-diagnostics]');
    const row = Array.from(panel.querySelectorAll('li')).find(item => item.textContent.includes(${JSON.stringify(key)}));
    row.querySelector('[data-pagination-open-source]').click();
  `);
  await until(`!document.querySelector('[data-layout-issues]') &&
    applicationEditor.state.selection.node?.attrs.link === ${JSON.stringify(key)}`);
  return {
    ...opened,
    ...await execute(`return {
      source: applicationEditor.state.selection.node?.attrs.link === ${JSON.stringify(key)},
      recovered: applicationEditor.view.dom.textContent.includes('Gambar ?'),
      exportEnabled: !document.querySelector('[data-editor-pdf-export]').disabled,
    }`),
  };
};
