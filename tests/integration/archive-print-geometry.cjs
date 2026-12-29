// Isolated fixture only. Compare every captured content context as it enters
// the native viewport. A long chapter can serve many consecutive print batches.
exports.inspectArchiveGeometry = (editorPDFTest, result) => {
  const contexts = [];
  result.printGeometry = contexts;
  editorPDFTest.inspectPrint(async (win) => {
    const check = await win.webContents.executeJavaScript(`(async () => {
      const viewport = document.querySelector('[data-print-viewport]');
      const sheet = viewport.querySelector('[data-print-context]');
      const context = Number(sheet.dataset.printContext);
      const page = Number(viewport.dataset.physicalPage);
      const snapshot = window.archiveProof ??= await window.editorPDFExperimental.init(
        new URLSearchParams(location.search).get('request')
      );
      if (snapshot.projection.views[page-1].page !== 1) return;
      const { editorPDFPresentation } = await import('/src/document-export/snapshot/presentation.ts');
      const [printed] = editorPDFPresentation({ children: [sheet] });
      const source = snapshot.presentation[context];
      const delta = [0,0,0,0];
      let differences = 0;
      const examples = [];
      for (let i=0; i<source.length; i++) {
        if (!printed[i]) break;
        if (source[i].some((value,j) => value !== printed[i][j])) {
          differences++;
          if (examples.length < 5) examples.push({index:i, source:source[i], printed:printed[i]});
          source[i].forEach((value,j) => {
            delta[j] = Math.max(delta[j],Math.abs(value-printed[i][j]));
          });
        }
      }
      return {context,page,boxes:source.length,printed:printed.length,differences,delta,examples};
    })()`);
    if (check) contexts.push(check);
  });
};
