const path = require("node:path");
const diagrams = process.env.HIGHTEX_FLOW_PDF_CASES === "diagram";
const listAndHeadingNumbers = "7.c.d.8.1.2.1.1";
exports.run = (context) =>
  require("./editor-section-pdf.cjs").run(context, {
    cases: process.env.HIGHTEX_FLOW_PDF_CASES?.split(",") ?? ["flow"],
    modes: ["both"],
    reportName: "flow-pdf.json",
    inputModule: diagrams ? "/tests/helpers/diagram-input.ts" : "/tests/helpers/text-flow-input.ts",
    inputFunction: diagrams ? "diagramInput" : "textFlowInput",
    generatedText: {
      flow: listAndHeadingNumbers,
      rules: "1.1",
      "cut-before": listAndHeadingNumbers,
      "cut-at": listAndHeadingNumbers,
      "cut-after": listAndHeadingNumbers,
    },
    cutOffsets: { "cut-before": -1, "cut-at": 0, "cut-after": 1 },
    requiredBreakReasons: { rules: ["widow", "orphan", "keep-with-next"] },
  });
if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  process.env.HIGHTEX_FLOW_PDF = "1";
  process.env.HIGHTEX_EDITOR_PDF_PIPELINE = "1";
  require("./editor-pagination.cjs");
}
